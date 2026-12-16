"""Deployment steps in English, Russian and Ukrainian. Commands are shared across languages."""

LABEL = ("Deployment guides", "Инструкции по установке", "Інструкції зі встановлення")
NEXT = ("Next", "Далее", "Далі")
HOME = ("Overview", "На главную", "На головну")
SOURCE = ("Project documentation", "Документация проекта", "Документація проєкту")

GUIDES = {
    "server": (
        ("Server and database", "Сервер и база данных", "Сервер і база даних"),
        ("Start here on a fresh Linux host with Git, Python 3, Docker Engine, Compose v2 and curl. Run the commands in one shell.",
         "Начните на чистом сервере Linux с Git, Python 3, Docker Engine, Compose v2 и curl. Выполняйте команды в одном терминале.",
         "Почніть на чистому сервері Linux з Git, Python 3, Docker Engine, Compose v2 і curl. Виконуйте команди в одному терміналі."),
        "backend/blob/main/docs/development.md",
        [
            (("Create credentials", "Создайте ключи доступа", "Створіть облікові дані"),
             ("For a new database only. Back up backend.env and mongo-keyfile privately. For an existing installation, keep the original files and database volume and skip initialization.",
              "Только для новой базы. Сохраните закрытую резервную копию backend.env и mongo-keyfile. Для действующего сервера сохраните исходные файлы и том базы, пропустите инициализацию.",
              "Лише для нової бази. Збережіть захищену резервну копію backend.env і mongo-keyfile. Для чинного сервера збережіть початкові файли й том бази та пропустіть ініціалізацію."),
             '''git clone https://github.com/Spurenleser-Tracker/backend.git
cd backend
python3 scripts/init_env.py
sudo chown 999:999 "$HOME/.config/spurenleser/secrets/mongo-keyfile"'''),
            (("Initialize MongoDB once", "Инициализируйте MongoDB один раз", "Ініціалізуйте MongoDB один раз"),
             ("Compose keeps MongoDB on a private network. Start the single-node replica set and wait for it to elect a primary.",
              "Compose оставляет MongoDB во внутренней сети. Запустите набор реплик из одного узла и дождитесь выбора основного узла.",
              "Compose залишає MongoDB у внутрішній мережі. Запустіть набір реплік з одного вузла й дочекайтеся вибору основного вузла."),
             """ENV_FILE="$HOME/.config/spurenleser/secrets/backend.env"
docker compose --env-file "$ENV_FILE" up -d --wait mongo
docker compose --env-file "$ENV_FILE" exec mongo mongosh --quiet --eval '
  db.getSiblingDB("admin").auth(process.env.MONGO_INITDB_ROOT_USERNAME, process.env.MONGO_INITDB_ROOT_PASSWORD)
  if (!db.getSiblingDB("local").system.replset.findOne()) {
    rs.initiate({_id:"rs0",members:[{_id:0,host:"mongo:27017"}]})
  }
  for (let i = 0; i < 60 && !db.hello().isWritablePrimary; i++) sleep(1000)
  if (!db.hello().isWritablePrimary) throw Error("No primary after 60 seconds")
'"""),
            (("Check the API", "Проверьте API", "Перевірте API"),
             ("Run from backend. Expect HTTP 200 on /readyz. If it fails, check the keyfile owner and the logs below. Keep port 18088 on localhost.",
              "Запустите из каталога backend. Ожидайте HTTP 200 от /readyz. Если ответа нет, проверьте владельца mongo-keyfile и журналы последней командой. Оставьте порт 18088 доступным только локально.",
              "Виконайте з каталогу backend. Очікуйте HTTP 200 від /readyz. Якщо відповіді немає, перевірте власника mongo-keyfile та журнали останньою командою. Залиште порт 18088 доступним лише локально."),
             """ENV_FILE="$HOME/.config/spurenleser/secrets/backend.env"
docker compose --env-file "$ENV_FILE" up --build -d api
curl -fi --retry 20 --retry-connrefused --retry-delay 1 http://127.0.0.1:18088/readyz
docker compose --env-file "$ENV_FILE" logs --tail 30 api mongo"""),
        ],
    ),
    "web": (
        ("Web app and HTTPS", "Веб-приложение и HTTPS", "Вебзастосунок і HTTPS"),
        ("Use the API host from step 1. Install Caddy as a system service and point a domain at this host. Allow inbound TCP ports 80 and 443.",
         "На сервере из первого шага установите Caddy как системную службу. Направьте домен на этот сервер и откройте входящие TCP-порты 80 и 443.",
         "На сервері з першого кроку встановіть Caddy як системну службу. Спрямуйте домен на цей сервер і відкрийте вхідні TCP-порти 80 і 443."),
        "spurenleser/blob/main/web-app/README.md",
        [
            (("Build the web client", "Соберите веб-клиент", "Зберіть вебклієнт"),
             ("Clone once. To rebuild, run the Compose command again from the updated spurenleser directory. Docker builds the app and runs nginx on local port 18888. The demo on GitHub Pages uses sample data.",
              "Клонируйте репозиторий один раз. Для повторной сборки запустите команду Compose из обновлённого каталога spurenleser. Docker соберёт приложение и запустит nginx на локальном порту 18888. Демо на GitHub Pages показывает тестовые данные.",
              "Клонуйте репозиторій один раз. Для повторної збірки запустіть команду Compose з оновленого каталогу spurenleser. Docker збере застосунок і запустить nginx на локальному порту 18888. Демо на GitHub Pages показує тестові дані."),
             """git clone https://github.com/Spurenleser-Tracker/spurenleser.git
cd spurenleser
docker compose -p spurenleser-web -f - up --build -d <<'YAML'
services:
  web:
    build:
      context: ./web-app
    restart: unless-stopped
    ports:
      - "127.0.0.1:18888:8080"
YAML
curl -I http://127.0.0.1:18888/"""),
            (("Route API requests", "Настройте маршруты", "Налаштуйте маршрути"),
             ("Add this block to /etc/caddy/Caddyfile. Replace tracker.example.org throughout with your domain. Caddy sends API requests to the backend and serves the map at the same origin.",
              "Добавьте блок в /etc/caddy/Caddyfile. Здесь и далее замените tracker.example.org своим доменом. Caddy направит запросы API на сервер и откроет карту на том же домене.",
              "Додайте блок до /etc/caddy/Caddyfile. Тут і далі замініть tracker.example.org своїм доменом. Caddy спрямує запити API на сервер і відкриє карту на тому самому домені."),
             """tracker.example.org {
    @api path /v1 /v1/* /healthz /readyz
    handle @api {
        reverse_proxy 127.0.0.1:18088 {
            header_up X-Tracker-Client-IP {remote_host}
        }
    }
    handle {
        reverse_proxy 127.0.0.1:18888
    }
}"""),
            (("Test from another network", "Проверьте из другой сети", "Перевірте з іншої мережі"),
             ("Reload only if validation passes. Expect HTTP 200. Open the domain on mobile data, register with email and password, then sign in. A 502 usually means one of the local ports is unreachable.",
              "Примените конфигурацию после успешной проверки. Ожидайте HTTP 200. Откройте сайт через мобильный интернет, зарегистрируйтесь по почте с паролем и войдите. При 502 проверьте доступность локальных портов.",
              "Застосуйте конфігурацію після успішної перевірки. Очікуйте HTTP 200. Відкрийте сайт через мобільний інтернет, зареєструйтеся за поштою з паролем і увійдіть. У разі 502 перевірте доступність локальних портів."),
             """sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
curl -fi https://tracker.example.org/readyz"""),
        ],
    ),
    "tracker": (
        ("Tracker setup", "Настройка трекера", "Налаштування трекера"),
        ("Check the PCB marking before flashing. Connect the cellular and GNSS antennas. Use a SIM with data, SMS and its SIM PIN disabled.",
         "Перед прошивкой проверьте маркировку платы. Подключите антенны сотовой связи и GNSS. Вставьте SIM с интернетом и SMS, заранее отключив PIN самой SIM.",
         "Перед прошиванням перевірте маркування плати. Під’єднайте антени мобільного зв’язку й GNSS. Вставте SIM з інтернетом і SMS, заздалегідь вимкнувши PIN самої SIM."),
        "firmware/blob/main/docs/board-setup.md",
        [
            (("Choose the board", "Выберите плату", "Виберіть плату"),
             ("The commands below are for a blank T-SIM7000G PCB 20200415 with 16 MiB flash. For a T-Call A7670E V1.0 (4 MiB), stop here and follow the separate T-Call instructions linked below. For an existing tracker, back up flash and follow the update procedure to preserve settings and telemetry.",
              "Команды ниже подходят для чистой T-SIM7000G PCB 20200415 с памятью 16 МиБ. Для T-Call A7670E V1.0 (4 МиБ) перейдите к отдельному разделу T-Call в документации ниже. Для действующего трекера сначала сделайте резервную копию памяти и следуйте процедуре обновления, чтобы сохранить настройки и телеметрию.",
              "Команди нижче призначені для чистої T-SIM7000G PCB 20200415 з пам’яттю 16 МіБ. Для T-Call A7670E V1.0 (4 МіБ) перейдіть до окремого розділу T-Call у документації нижче. Для чинного трекера спочатку створіть резервну копію пам’яті й дотримуйтеся процедури оновлення, щоб зберегти налаштування й телеметрію."), ""),
            (("Install from source", "Установите прошивку из исходников", "Встановіть прошивку з вихідного коду"),
             ("Activate ESP-IDF 6.1.1 on your computer. Remove the microSD card and connect a USB data cable. Replace /dev/ttyUSB0 with the board port. USB setup requires firmware 0.13.6 or newer. Check the version before using a prebuilt image.",
              "Активируйте ESP-IDF 6.1.1 на компьютере. Извлеките microSD и подключите USB-кабель с передачей данных. Замените /dev/ttyUSB0 портом платы. Для настройки по USB нужна версия 0.13.6 или новее. Проверьте версию, если используете готовый образ.",
              "Активуйте ESP-IDF 6.1.1 на комп’ютері. Вийміть microSD та під’єднайте USB-кабель для передавання даних. Замініть /dev/ttyUSB0 портом плати. Для налаштування через USB потрібна версія 0.13.6 або новіша. Перевірте версію, якщо використовуєте готовий образ."),
             """git clone https://github.com/Spurenleser-Tracker/firmware.git
cd firmware
idf.py build
idf.py -p /dev/ttyUSB0 flash
python tools/usb_setup.py --port /dev/ttyUSB0"""),
            (("Link the tracker", "Привяжите трекер", "Прив’яжіть трекер"),
             ("Enter the owner phone number with country code and a new 6–8 digit PIN. At tracker> run NETWORK, enter the carrier APN and your own HTTPS address instead of the default. Run UPLOAD NOW, then GET CLOUD until registered=1. If registration stalls, check mobile data and the server address.",
              "Введите номер владельца с кодом страны и новый PIN из 6–8 цифр. В строке tracker> выполните NETWORK, укажите APN оператора и свой HTTPS-адрес вместо предложенного. Выполните UPLOAD NOW, затем повторяйте GET CLOUD до registered=1. Если регистрации нет, проверьте мобильный интернет и адрес сервера.",
              "Введіть номер власника з кодом країни та новий PIN із 6–8 цифр. У рядку tracker> виконайте NETWORK, вкажіть APN оператора і власну HTTPS-адресу замість запропонованої. Виконайте UPLOAD NOW, далі повторюйте GET CLOUD до registered=1. Якщо реєстрації немає, перевірте мобільний інтернет і адресу сервера."), ""),
            (("Verify the first position", "Проверьте первую точку", "Перевірте першу точку"),
             ("Run GET CLAIM privately. In the web app, choose Add tracker and enter the ID, single-use claim code and a name. Take the tracker outside, run UPLOAD NOW and check the timestamp on the map. Keep the PIN and claim code private.",
              "Выполните GET CLAIM без записи терминала. В веб-приложении выберите «Добавить трекер», укажите ID, одноразовый код и имя. Вынесите трекер под открытое небо, выполните UPLOAD NOW и проверьте время точки на карте. Храните PIN и код привязки в секрете.",
              "Виконайте GET CLAIM без запису термінала. У вебзастосунку виберіть «Додати трекер», введіть ID, одноразовий код та ім’я. Винесіть трекер просто неба, виконайте UPLOAD NOW і перевірте час точки на карті. Зберігайте PIN і код прив’язки в таємниці."), ""),
        ],
    ),
    "android": (
        ("Android app", "Приложение Android", "Застосунок Android"),
        ("Optional if you use the web app. Use a phone with Android 8 or later and a computer with JDK 17, Git, Android SDK 35, Build Tools 35.0.0 and adb.",
         "Если пользуетесь веб-клиентом, этот шаг необязателен. Нужны телефон с Android 8 или новее и компьютер с JDK 17, Git, Android SDK 35, Build Tools 35.0.0 и adb.",
         "Якщо користуєтеся вебклієнтом, цей крок необов’язковий. Потрібні телефон з Android 8 або новішою версією та комп’ютер з JDK 17, Git, Android SDK 35, Build Tools 35.0.0 і adb."),
        "android/blob/main/docs/building.md",
        [
            (("Build a signed release APK", "Соберите подписанный APK", "Зберіть підписаний APK"),
             ("Set JAVA_HOME to JDK 17 and ANDROID_HOME to the SDK directory. Accept the SDK licenses in Android Studio. Open the cloned project in Android Studio. Choose Build → Generate Signed Bundle / APK → APK, select or create a private keystore outside the repository and choose release. Back up the key for updates.",
              "Укажите путь к JDK 17 в JAVA_HOME, а к SDK в ANDROID_HOME. Примите лицензии SDK в Android Studio. Откройте клонированный проект в Android Studio. В меню Build → Generate Signed Bundle / APK → APK выберите или создайте хранилище ключей вне репозитория и выберите release. Сохраните резервную копию ключа для обновлений.",
              "Вкажіть шлях до JDK 17 у JAVA_HOME, а до SDK в ANDROID_HOME. Прийміть ліцензії SDK в Android Studio. Відкрийте клонований проєкт в Android Studio. У меню Build → Generate Signed Bundle / APK → APK виберіть або створіть сховище ключів поза репозиторієм і виберіть release. Збережіть резервну копію ключа для оновлень."),
             """git clone https://github.com/Spurenleser-Tracker/android.git
cd android"""),
            (("Install on the phone", "Установите на телефон", "Встановіть на телефон"),
             ("Enable USB debugging and authorize your computer. Replace SERIAL with the device ID from adb devices. Replace APK_PATH with the signed APK path. Disable USB debugging after installation. If the signature differs, rebuild with the original key. Uninstalling removes local Bluetooth keys.",
              "Включите отладку по USB и разрешите подключение компьютера. Подставьте вместо SERIAL идентификатор из adb devices. Вместо APK_PATH укажите путь к подписанному APK. После установки отключите отладку по USB. При несовпадении подписи соберите APK со старым ключом. Удаление приложения стирает локальные ключи Bluetooth.",
              "Увімкніть налагодження через USB і дозвольте підключення комп’ютера. Замініть SERIAL ідентифікатором з adb devices. Замість APK_PATH вкажіть шлях до підписаного APK. Після встановлення вимкніть налагодження через USB. Якщо підпис відрізняється, зберіть APK з початковим ключем. Видалення застосунку стирає локальні ключі Bluetooth."),
             """adb devices
adb -s SERIAL install -r "APK_PATH"
"""),
            (("Open your map", "Откройте карту", "Відкрийте карту"),
             ("Before signing in, replace the default server with your HTTPS origin, for example https://tracker.example.org, without /v1. Use the same account as on the web. The linked tracker should appear automatically. If it does not, check the domain and account first.",
              "До входа замените сервер по умолчанию своим HTTPS-адресом, например https://tracker.example.org, без /v1. Войдите под тем же аккаунтом, что и в веб-клиенте. Привязанный трекер появится автоматически. Если его нет, сверьте домен и аккаунт.",
              "До входу замініть сервер за замовчуванням власною HTTPS-адресою, наприклад https://tracker.example.org, без /v1. Увійдіть з тим самим обліковим записом, що й у вебклієнті. Прив’язаний трекер з’явиться автоматично. Якщо його немає, звірте домен і обліковий запис."), ""),
        ],
    ),
}
