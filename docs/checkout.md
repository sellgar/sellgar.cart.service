# Подготовка Cart для Order

Статус: реализация Cart, development. Основание: согласованный путь оформления
и запрос продолжить разработку от 2026-11-28. Связка с Order, Store и тестовым
Payment проверена локально; публичный gateway и экраны оформления не подключены.

## Граница этапа

- Добавить внутренний `cart.checkout.preview`: расчёт только выбранных строк из
  серверных проекций Cart в одном согласованном снимке PostgreSQL.
- Preview не резервирует остаток, не закрепляет строки и не создаёт заказ.
- Order сохраняет этот результат в своём draft до показа экрана оформления.
  При подтверждении Order использует сохранённую цену, а не цену из нового preview
  или тела браузерного запроса. По решению пользователя от 2026-11-28 на первом
  этапе draft не имеет срока действия.
- Добавить `cart.checkout.get` для восстановления текущего состояния подготовки.
- Сохранить prepare/complete/cancel, идемпотентность, отмену до prepare, удаление
  только выбранных строк и завершение старого checkout после закрытия owner.
- Выделить явную FSM существующих переходов. Не вводить новый workflow engine.

Вне ответственности Cart: реализация Order/Payment, публичный checkout API, экраны,
автоматическое истечение draft, резерв Cart и архивирование существующих заказов.

## Контракты

Preview: `{ownerUuid, shopUuid, cartUuid, items: [{recordUuid, quantity,
expectedItemVersion}]}`. Версия и количество должны совпадать с Cart. Пустой выбор,
дубли, отсутствующие/чужие/недоступные строки и занятые другим checkout отклоняются.
Цены и наименования приходят исключительно из серверных проекций. Денежные значения
передаются десятичными строками. Изменение проекции цены не обязано менять версию
строки Cart: зафиксированное соглашение принадлежит draft Order.

Ответ preview: `{cartUuid, ownerUuid, shop: {uuid, name}, currencyCode, items,
itemsTotal}`. Каждая строка содержит record/offer/product/variant UUID, наименования,
артикул, уточнения, изображение, количество, expectedItemVersion, unitPrice и subtotal.
Ответ — сущность, без data/meta. Никаких сумм на входе.

Get: `{ownerUuid, shopUuid, cartUuid, checkoutUuid}` →
`{checkoutUuid, cartUuid, status}`. Неизвестный checkout — 404, чужой scope не читается.
Get разрешён для закрытой корзины: завершение старого Order не зависит от сессии.

FSM: отсутствует + prepare → prepared; prepared + complete → completed;
prepared + cancel → cancelled; отсутствует + cancel → cancelled (tombstone).
Повторы не создают эффект; prepare после terminal не оживляет строки.
completed + cancel, cancelled + complete и отсутствует + complete запрещены.

Prepare обновляет доступность через владельцев и проверяет состав/версии. Он не
передаёт новую цену в Order и не заменяет сохранённое соглашение. После принятия
Order и полного резерва Store событие `order.checkout.completed` удаляет только
закреплённые строки. Cancel освобождает их при подтверждённом отказе оформления.

## Приёмка

Unit: FSM, входной контракт. PostgreSQL в случайной схеме: выбранный расчёт,
точные суммы, отсутствие эффектов preview, изменение цены после preview,
конфликт количества/версии, изоляция owner/shop, недоступные строки,
чтение состояния после потери ответа и после закрытия владельца.
Build и изолированный RMQ smoke новых команд. Пользовательская схема не мигрируется.

## Проверено

- `yarn build`: успешно.
- `yarn test --runInBand`: 49 бизнес/контрактных unit-тестов, 7 suites.
- `yarn test:integration`: 47 тестов, 4 suites, включая настоящий RabbitMQ transport.
- Preview, prepare, get, cancel, повторы и ошибки входа проверены через отдельную
  auto-delete очередь с реальными Cart providers и PostgreSQL в случайной схеме.
  Только внешние Store/Shop/Product adapters в этом тесте возвращают fixture-данные;
  полный межсервисный путь отдельно проверен скриптом workspace
  `agent/scripts/smoke-order-checkout.cjs` с настоящими Order, Store, Payment и outbox.
- Проверены чтение цен в одном снимке при конкурентной записи и сохранение ранее
  выданного расчёта после изменения проекции. Долговечное хранение расчёта в draft
  реализовано в Order и проверено сквозным smoke; Cart не хранит такой draft за него.
- DTO разнесены по отдельным файлам, денежные поля не принимаются от клиента.
- Order completion принимает decimal string версии PostgreSQL bigint без потери
  точности, сохраняя поддержку прежнего безопасного integer envelope. Это проверено
  реальным outbox Order → Cart в сквозном smoke.
- Схемы и временные consumers удаляются после проверки. Изменения не опубликованы.

## Изображения

Cart хранит `image_snapshot` (File UUID, имя, статус, версия) и
`variant_image_snapshot` (variant UUID, image UUID, sort order). Обе ссылки
таблицы связи защищены FK. Product сообщает ассоциации; его вложенные имена
файлов игнорируются. Метаданные приходят напрямую из File `file.updated.v1`.
Image использует общий inbox/version/gap/recovery и Cart outbox, включая приватные
уведомления об изменении проекции. Удалённый файл остаётся tombstone;
изображение исчезает из доступного preview без удаления связи с вариантом.

Bootstrap и missing-parent recovery читают `file.getSnapshot` для отсутствующих
Image перед применением Product. Чтение корзины и checkout preview не обращаются
в File/Product. Авторитетный Product snapshot равной версии восстанавливает
полные связи после миграции без повторных уведомлений при неизменных данных.

Cart API возвращает выбранную `image: {uuid,fileName}|null`; отдельного `imageUuid` в позиции корзины нет.
Административный `cart.admin.getByUuid` дополнительно сохраняет свой существующий плоский
`imageUuid`, вычисленный из этой же relation. Admin Gateway и админка не меняют контракт;
отдельного источника идентификатора и чтения старой колонки нет.
Preview выбирает первое ready-изображение по sort order/UUID и передаёт
`imagePath: /images/<uuid>` либо null. Это публичный путь относительно CDN origin,
не исходное имя файла и не внутренний storageKey. Order фиксирует его в JSONB;
изменения проекций Cart не меняют снимок заказа.

Порядок rollout: File migration/application → Order и Client gateway →
остановка старого Cart, Cart migration и запуск нового Cart. Product не требует изменений.
Миграция заменяет variant_snapshot.image_uuid таблицей связей: старый Cart
нельзя оставлять работающим с новой схемой; обычный migrate-before-rollout без
координации остановки для этой миграции не подходит. Миграция Cart сохраняет прежний
image UUID как связь с sort order=0; metadata помечаются sync_pending до recovery.
Витрина подключается к новому полю снимка отдельным этапом.

Начальное восстановление запускается из bootstrap после подключения RMQ consumers,
как и Identity recovery. Поэтому подписка на события уже существует в момент
чтения исходных снимков. Повторный start не создаёт второй timer.
