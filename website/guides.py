"""Deployment steps in English, Russian, Ukrainian and German. Commands are shared across languages."""

LABEL = ("Setup guides", "Инструкции по настройке", "Інструкції з налаштування", "Einrichtungsanleitungen")
NEXT = ("Next", "Далее", "Далі", "Weiter")
HOME = ("Overview", "На главную", "На головну", "Übersicht")
SOURCE = ("Project documentation", "Документация проекта", "Документація проєкту", "Projektdokumentation")

GUIDES = {
    "server": (
        ("Server and database", "Сервер и база данных", "Сервер і база даних", "Server und Datenbank"),
        ("Start here on a fresh Linux host with Git, Python 3, Docker Engine, Compose v2 and curl. Run the commands in one shell.",
         "Начните на чистом сервере Linux с Git, Python 3, Docker Engine, Compose v2 и curl. Выполняйте команды в одном терминале.",
         "Почніть на чистому сервері Linux з Git, Python 3, Docker Engine, Compose v2 і curl. Виконуйте команди в одному терміналі.",
         "Beginne auf einem frischen Linux-Host mit Git, Python 3, Docker Engine, Compose v2 und curl. Führe die Befehle in einem Terminal aus."),
        "backend/blob/main/docs/development.md",
        [
            (("Create credentials", "Создайте ключи доступа", "Створіть облікові дані", "Zugangsdaten erstellen"),
             ("For a new database only. Back up backend.env and mongo-keyfile privately. For an existing installation, keep the original files and database volume and skip initialization.",
              "Только для новой базы. Сохраните закрытую резервную копию backend.env и mongo-keyfile. Для действующего сервера сохраните исходные файлы и том базы, пропустите инициализацию.",
              "Лише для нової бази. Збережіть захищену резервну копію backend.env і mongo-keyfile. Для чинного сервера збережіть початкові файли й том бази та пропустіть ініціалізацію.",
              "Nur für eine neue Datenbank. Sichere backend.env und mongo-keyfile an einem geschützten Ort. Bei einer bestehenden Installation behältst du die ursprünglichen Dateien und das Datenbank-Volume und überspringst die Initialisierung."),
             '''git clone https://github.com/Spurenleser-Tracker/backend.git
cd backend
python3 scripts/init_env.py
sudo chown 999:999 "$HOME/.config/spurenleser/secrets/mongo-keyfile"'''),
            (("Initialize MongoDB once", "Инициализируйте MongoDB один раз", "Ініціалізуйте MongoDB один раз", "MongoDB einmalig initialisieren"),
             ("Compose keeps MongoDB on a private network. Start the single-node replica set and wait for it to elect a primary.",
              "Compose оставляет MongoDB во внутренней сети. Запустите набор реплик из одного узла и дождитесь выбора основного узла.",
              "Compose залишає MongoDB у внутрішній мережі. Запустіть набір реплік з одного вузла й дочекайтеся вибору основного вузла.",
              "Compose hält MongoDB in einem privaten Netzwerk. Starte das Replikatset mit einem Knoten und warte, bis es einen primären Knoten gewählt hat."),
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
            (("Check the API", "Проверьте API", "Перевірте API", "API prüfen"),
             ("Run from backend. Expect HTTP 200 on /readyz. If it fails, check the keyfile owner and the logs below. Keep port 18088 on localhost.",
              "Запустите из каталога backend. Ожидайте HTTP 200 от /readyz. Если ответа нет, проверьте владельца mongo-keyfile и журналы последней командой. Оставьте порт 18088 доступным только локально.",
              "Виконайте з каталогу backend. Очікуйте HTTP 200 від /readyz. Якщо відповіді немає, перевірте власника mongo-keyfile та журнали останньою командою. Залиште порт 18088 доступним лише локально.",
              "Führe die Befehle im Verzeichnis backend aus. /readyz sollte HTTP 200 liefern. Falls das fehlschlägt, prüfe den Eigentümer der Schlüsseldatei und die Logs mit dem letzten Befehl. Lass Port 18088 nur auf localhost erreichbar."),
             """ENV_FILE="$HOME/.config/spurenleser/secrets/backend.env"
docker compose --env-file "$ENV_FILE" up --build -d api
curl -fi --retry 20 --retry-connrefused --retry-delay 1 http://127.0.0.1:18088/readyz
docker compose --env-file "$ENV_FILE" logs --tail 30 api mongo"""),
        ],
    ),
    "web": (
        ("Web app and HTTPS", "Веб-приложение и HTTPS", "Вебзастосунок і HTTPS", "Web-App und HTTPS"),
        ("Use the API host from step 1. Install Caddy as a system service and point a domain at this host. Allow inbound TCP ports 80 and 443.",
         "На сервере из первого шага установите Caddy как системную службу. Направьте домен на этот сервер и откройте входящие TCP-порты 80 и 443.",
         "На сервері з першого кроку встановіть Caddy як системну службу. Спрямуйте домен на цей сервер і відкрийте вхідні TCP-порти 80 і 443.",
         "Nutze den API-Host aus Schritt 1. Installiere Caddy als Systemdienst und richte eine Domain für diesen Host ein. Erlaube eingehende TCP-Verbindungen auf Port 80 und 443."),
        "spurenleser/blob/main/web-app/README.md",
        [
            (("Build the web client", "Соберите веб-клиент", "Зберіть вебклієнт", "Web-Client bauen"),
             ("Clone once. To rebuild, run the Compose command again from the updated spurenleser directory. Docker builds the app and runs nginx on local port 18888. The demo on GitHub Pages uses sample data.",
              "Клонируйте репозиторий один раз. Для повторной сборки запустите команду Compose из обновлённого каталога spurenleser. Docker соберёт приложение и запустит nginx на локальном порту 18888. Демо на GitHub Pages показывает тестовые данные.",
              "Клонуйте репозиторій один раз. Для повторної збірки запустіть команду Compose з оновленого каталогу spurenleser. Docker збере застосунок і запустить nginx на локальному порту 18888. Демо на GitHub Pages показує тестові дані.",
              "Klonen genügt einmal. Führe für einen neuen Build den Compose-Befehl erneut im aktualisierten Verzeichnis spurenleser aus. Docker baut die App und startet nginx auf dem lokalen Port 18888. Die Demo auf GitHub Pages nutzt Beispieldaten."),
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
            (("Route API requests", "Настройте маршруты", "Налаштуйте маршрути", "API-Anfragen weiterleiten"),
             ("Add this block to /etc/caddy/Caddyfile. Replace tracker.example.org throughout with your domain. Caddy sends API requests to the backend and serves the map at the same origin.",
              "Добавьте блок в /etc/caddy/Caddyfile. Здесь и далее замените tracker.example.org своим доменом. Caddy направит запросы API на сервер и откроет карту на том же домене.",
              "Додайте блок до /etc/caddy/Caddyfile. Тут і далі замініть tracker.example.org своїм доменом. Caddy спрямує запити API на сервер і відкриє карту на тому самому домені.",
              "Füge diesen Block in /etc/caddy/Caddyfile ein. Ersetze tracker.example.org überall durch deine Domain. Caddy leitet API-Anfragen an das Backend weiter und stellt die Karte unter derselben Adresse bereit."),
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
            (("Test from another network", "Проверьте из другой сети", "Перевірте з іншої мережі", "Aus einem anderen Netz testen"),
             ("Reload only if validation passes. Expect HTTP 200. Open the domain on mobile data, register with email and password, then sign in. A 502 usually means one of the local ports is unreachable.",
              "Примените конфигурацию после успешной проверки. Ожидайте HTTP 200. Откройте сайт через мобильный интернет, зарегистрируйтесь по почте с паролем и войдите. При 502 проверьте доступность локальных портов.",
              "Застосуйте конфігурацію після успішної перевірки. Очікуйте HTTP 200. Відкрийте сайт через мобільний інтернет, зареєструйтеся за поштою з паролем і увійдіть. У разі 502 перевірте доступність локальних портів.",
              "Lade die Konfiguration nur nach erfolgreicher Prüfung neu. Erwarte HTTP 200. Öffne die Domain über Mobilfunk, registriere dich mit E-Mail und Passwort und melde dich an. Bei 502 ist meist einer der lokalen Ports nicht erreichbar."),
             """sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
curl -fi https://tracker.example.org/readyz"""),
        ],
    ),
    "tracker": (
        ("Tracker setup", "Настройка трекера", "Налаштування трекера", "Tracker einrichten"),
        ("Check the PCB marking before flashing. Connect the cellular and GNSS antennas. Use a SIM with data, SMS and its SIM PIN disabled.",
         "Перед прошивкой проверьте маркировку платы. Подключите антенны сотовой связи и GNSS. Вставьте SIM с интернетом и SMS, заранее отключив PIN самой SIM.",
         "Перед прошиванням перевірте маркування плати. Під’єднайте антени мобільного зв’язку й GNSS. Вставте SIM з інтернетом і SMS, заздалегідь вимкнувши PIN самої SIM.",
         "Prüfe vor dem Flashen die Platinenkennzeichnung. Schließe Mobilfunk- und GNSS-Antennen an. Nutze eine SIM mit Daten und SMS und deaktiviere ihre PIN-Abfrage."),
        "firmware/blob/main/docs/board-setup.md",
        [
            (("Choose the board", "Выберите плату", "Виберіть плату", "Platine auswählen"),
             ("The commands below are for a blank T-SIM7000G PCB 20200415 with 16 MiB flash. For a T-Call A7670E V1.0 (4 MiB), stop here and follow the separate T-Call instructions linked below. For an existing tracker, back up flash and follow the update procedure to preserve settings and telemetry.",
              "Команды ниже подходят для чистой T-SIM7000G PCB 20200415 с памятью 16 МиБ. Для T-Call A7670E V1.0 (4 МиБ) перейдите к отдельному разделу T-Call в документации ниже. Для действующего трекера сначала сделайте резервную копию памяти и следуйте процедуре обновления, чтобы сохранить настройки и телеметрию.",
              "Команди нижче призначені для чистої T-SIM7000G PCB 20200415 з пам’яттю 16 МіБ. Для T-Call A7670E V1.0 (4 МіБ) перейдіть до окремого розділу T-Call у документації нижче. Для чинного трекера спочатку створіть резервну копію пам’яті й дотримуйтеся процедури оновлення, щоб зберегти налаштування й телеметрію.",
              "Die folgenden Befehle gelten für eine leere T-SIM7000G PCB 20200415 mit 16 MiB Flash. Halte bei einer T-Call A7670E V1.0 (4 MiB) hier an und folge der unten verlinkten T-Call-Anleitung. Sichere bei einem vorhandenen Tracker den Flash und folge der Update-Anleitung, damit Einstellungen und Telemetrie erhalten bleiben."), ""),
            (("Install from source", "Установите прошивку из исходников", "Встановіть прошивку з вихідного коду", "Aus dem Quellcode installieren"),
             ("Activate ESP-IDF 6.1.1 on your computer. Remove the microSD card and connect a USB data cable. Replace /dev/ttyUSB0 with the board port. USB setup requires firmware 0.13.6 or newer. Check the version before using a prebuilt image.",
              "Активируйте ESP-IDF 6.1.1 на компьютере. Извлеките microSD и подключите USB-кабель с передачей данных. Замените /dev/ttyUSB0 портом платы. Для настройки по USB нужна версия 0.13.6 или новее. Проверьте версию, если используете готовый образ.",
              "Активуйте ESP-IDF 6.1.1 на комп’ютері. Вийміть microSD та під’єднайте USB-кабель для передавання даних. Замініть /dev/ttyUSB0 портом плати. Для налаштування через USB потрібна версія 0.13.6 або новіша. Перевірте версію, якщо використовуєте готовий образ.",
              "Aktiviere ESP-IDF 6.1.1 auf deinem Computer. Entferne die microSD-Karte und schließe ein USB-Datenkabel an. Ersetze /dev/ttyUSB0 durch den Port der Platine. Die USB-Einrichtung erfordert Firmware 0.13.6 oder neuer. Prüfe die Version vor der Nutzung eines fertigen Images."),
             """git clone https://github.com/Spurenleser-Tracker/firmware.git
cd firmware
idf.py build
idf.py -p /dev/ttyUSB0 flash
python tools/usb_setup.py --port /dev/ttyUSB0"""),
            (("Link the tracker", "Привяжите трекер", "Прив’яжіть трекер", "Tracker verknüpfen"),
             ("Enter the owner phone number with country code and a new 6–8 digit PIN. At tracker> run NETWORK, enter the carrier APN and your own HTTPS address instead of the default. Run UPLOAD NOW, then GET CLOUD until registered=1. If registration stalls, check mobile data and the server address.",
              "Введите номер владельца с кодом страны и новый PIN из 6–8 цифр. В строке tracker> выполните NETWORK, укажите APN оператора и свой HTTPS-адрес вместо предложенного. Выполните UPLOAD NOW, затем повторяйте GET CLOUD до registered=1. Если регистрации нет, проверьте мобильный интернет и адрес сервера.",
              "Введіть номер власника з кодом країни та новий PIN із 6–8 цифр. У рядку tracker> виконайте NETWORK, вкажіть APN оператора і власну HTTPS-адресу замість запропонованої. Виконайте UPLOAD NOW, далі повторюйте GET CLOUD до registered=1. Якщо реєстрації немає, перевірте мобільний інтернет і адресу сервера.",
              "Gib die Telefonnummer des Eigentümers mit Ländervorwahl und eine neue PIN mit 6–8 Ziffern ein. Führe bei tracker> NETWORK aus und gib den APN des Anbieters sowie deine eigene HTTPS-Adresse statt der Standardadresse ein. Führe UPLOAD NOW aus und danach GET CLOUD, bis registered=1 erscheint. Falls die Registrierung stockt, prüfe mobile Daten und Serveradresse."), ""),
            (("Verify the first position", "Проверьте первую точку", "Перевірте першу точку", "Erste Position prüfen"),
             ("Run GET CLAIM privately. Open the web tracker selector and choose Add tracker. Select I already have a linking code, paste the reply and enter a name. Take the tracker outside, run UPLOAD NOW and check the timestamp on the map. Keep the PIN and claim code private.",
              "Выполните GET CLAIM без записи терминала. На карте откройте список трекеров, выберите «Добавить трекер» → «У меня уже есть код привязки». Вставьте ответ и укажите имя. Вынесите трекер под открытое небо, выполните UPLOAD NOW и проверьте время точки на карте. Храните PIN и код привязки в секрете.",
              "Виконайте GET CLAIM без запису термінала. На карті відкрийте список трекерів, виберіть «Додати трекер» → «У мене вже є код прив’язки». Вставте відповідь та вкажіть назву. Винесіть трекер просто неба, виконайте UPLOAD NOW і перевірте час точки на карті. Зберігайте PIN і код прив’язки в таємниці.",
              "Führe GET CLAIM ohne öffentliche Protokollierung aus. Öffne die Trackerauswahl im Web und wähle Tracker hinzufügen. Wähle Ich habe bereits einen Verknüpfungscode, füge die Antwort ein und gib einen Namen ein. Bring den Tracker ins Freie, führe UPLOAD NOW aus und prüfe den Zeitstempel auf der Karte. Halte PIN und Verknüpfungscode geheim."), ""),
        ],
    ),
    "android": (
        ("Android app", "Приложение Android", "Застосунок Android", "Android-App"),
        ("Optional if you use the web app. Use a phone with Android 8 or later and a computer with JDK 17, Git, Android SDK 35, Build Tools 35.0.0 and adb.",
         "Если пользуетесь веб-клиентом, этот шаг необязателен. Нужны телефон с Android 8 или новее и компьютер с JDK 17, Git, Android SDK 35, Build Tools 35.0.0 и adb.",
         "Якщо користуєтеся вебклієнтом, цей крок необов’язковий. Потрібні телефон з Android 8 або новішою версією та комп’ютер з JDK 17, Git, Android SDK 35, Build Tools 35.0.0 і adb.",
         "Optional, wenn du die Web-App nutzt. Du brauchst ein Telefon mit Android 8 oder neuer und einen Computer mit JDK 17, Git, Android SDK 35, Build Tools 35.0.0 und adb."),
        "android/blob/main/docs/building.md",
        [
            (("Build a signed release APK", "Соберите подписанный APK", "Зберіть підписаний APK", "Signierte Release-APK bauen"),
             ("Set JAVA_HOME to JDK 17 and ANDROID_HOME to the SDK directory. Accept the SDK licenses in Android Studio. Open the cloned project in Android Studio. Choose Build → Generate Signed Bundle / APK → APK, select or create a private keystore outside the repository and choose release. Back up the key for updates.",
              "Укажите путь к JDK 17 в JAVA_HOME, а к SDK в ANDROID_HOME. Примите лицензии SDK в Android Studio. Откройте клонированный проект в Android Studio. В меню Build → Generate Signed Bundle / APK → APK выберите или создайте хранилище ключей вне репозитория и выберите release. Сохраните резервную копию ключа для обновлений.",
              "Вкажіть шлях до JDK 17 у JAVA_HOME, а до SDK в ANDROID_HOME. Прийміть ліцензії SDK в Android Studio. Відкрийте клонований проєкт в Android Studio. У меню Build → Generate Signed Bundle / APK → APK виберіть або створіть сховище ключів поза репозиторієм і виберіть release. Збережіть резервну копію ключа для оновлень.",
              "Setze JAVA_HOME auf JDK 17 und ANDROID_HOME auf das SDK-Verzeichnis. Akzeptiere die SDK-Lizenzen in Android Studio. Öffne dort das geklonte Projekt. Wähle Build → Generate Signed Bundle / APK → APK, wähle oder erstelle einen privaten Keystore außerhalb des Repositories und wähle release. Sichere den Schlüssel für Updates."),
             """git clone https://github.com/Spurenleser-Tracker/android.git
cd android"""),
            (("Install on the phone", "Установите на телефон", "Встановіть на телефон", "Auf dem Telefon installieren"),
             ("Enable USB debugging and authorize your computer. Replace SERIAL with the device ID from adb devices. Replace APK_PATH with the signed APK path. Disable USB debugging after installation. If the signature differs, rebuild with the original key. Uninstalling removes local Bluetooth keys.",
              "Включите отладку по USB и разрешите подключение компьютера. Подставьте вместо SERIAL идентификатор из adb devices. Вместо APK_PATH укажите путь к подписанному APK. После установки отключите отладку по USB. При несовпадении подписи соберите APK со старым ключом. Удаление приложения стирает локальные ключи Bluetooth.",
              "Увімкніть налагодження через USB і дозвольте підключення комп’ютера. Замініть SERIAL ідентифікатором з adb devices. Замість APK_PATH вкажіть шлях до підписаного APK. Після встановлення вимкніть налагодження через USB. Якщо підпис відрізняється, зберіть APK з початковим ключем. Видалення застосунку стирає локальні ключі Bluetooth.",
              "Aktiviere USB-Debugging und autorisiere deinen Computer. Ersetze SERIAL durch die Geräte-ID aus adb devices und APK_PATH durch den Pfad zur signierten APK. Deaktiviere USB-Debugging nach der Installation. Bei abweichender Signatur baue die APK mit dem ursprünglichen Schlüssel neu. Beim Deinstallieren gehen lokale Bluetooth-Schlüssel verloren."),
             """adb devices
adb -s SERIAL install -r "APK_PATH"
"""),
            (("Open your map", "Откройте карту", "Відкрийте карту", "Karte öffnen"),
             ("Before signing in, replace the default server with your HTTPS origin, for example https://tracker.example.org, without /v1. Use the same account as on the web. The linked tracker should appear automatically. If it does not, check the domain and account first.",
              "До входа замените сервер по умолчанию своим HTTPS-адресом, например https://tracker.example.org, без /v1. Войдите под тем же аккаунтом, что и в веб-клиенте. Привязанный трекер появится автоматически. Если его нет, сверьте домен и аккаунт.",
              "До входу замініть сервер за замовчуванням власною HTTPS-адресою, наприклад https://tracker.example.org, без /v1. Увійдіть з тим самим обліковим записом, що й у вебклієнті. Прив’язаний трекер з’явиться автоматично. Якщо його немає, звірте домен і обліковий запис.",
              "Ersetze vor der Anmeldung den Standardserver durch deine HTTPS-Adresse, zum Beispiel https://tracker.example.org, ohne /v1. Nutze dasselbe Konto wie im Web. Der verknüpfte Tracker sollte automatisch erscheinen. Falls nicht, prüfe zuerst Domain und Konto."), ""),
        ],
    ),
    "boards": (
        ("Supported boards", "Поддерживаемые платы", "Підтримувані плати", "Unterstützte Platinen"),
        ("We recommend the T-SIM7000G for new trackers. Check which networks your carrier supports and match the firmware to the board revision.",
         "Для нового трекера рекомендуем T-SIM7000G. Проверьте, какие сети поддерживает ваш оператор, и выберите прошивку для своей ревизии платы.",
         "Для нового трекера рекомендуємо T-SIM7000G. Перевірте, які мережі підтримує ваш оператор, і виберіть прошивку для своєї ревізії плати.",
         "Für neue Tracker empfehlen wir das T-SIM7000G. Prüfe, welche Netze dein Mobilfunkanbieter unterstützt, und wähle die Firmware für deine Platinenrevision."),
        "firmware/blob/main/docs/board-setup.md",
        [],
    ),
    "external-trackers": (
        ("Third-party GPS trackers", "Сторонние GPS-трекеры", "Сторонні GPS-трекери", "GPS-Tracker von Drittanbietern"),
        ("Support is experimental. We expect these models to work based on their protocols. We tested the server with simulated packets. We have yet to verify any of these models on physical hardware.",
         "Поддержка экспериментальная. По описаниям протоколов эти модели могут работать со Spurenleser. Мы проверили приём тестовых пакетов. Ни одну из перечисленных моделей мы пока не проверяли на реальном устройстве.",
         "Підтримка експериментальна. За описами протоколів ці моделі можуть працювати зі Spurenleser. Ми перевірили приймання тестових пакетів. Жодну з наведених моделей ми ще не перевіряли на реальному пристрої.",
         "Die Unterstützung ist experimentell. Aufgrund ihrer Protokolle erwarten wir, dass diese Modelle funktionieren. Wir haben den Server mit simulierten Paketen getestet. Keines der Modelle wurde bisher an echter Hardware geprüft."),
        "spurenleser",
        [
            (("Check connectivity before changing settings", "Проверьте доступ к серверу", "Перевірте доступ до сервера", "Verbindung vor Änderungen prüfen"),
             ("The current project server accepts tracker TCP traffic only on its local network. An ordinary mobile SIM cannot reach it. If you run your own server, enable the protocol and provide a private route from the SIM to the assigned host and port. The HTTPS website alone cannot receive these packets. Leave the tracker on its current service until you have a working route.",
              "Сейчас сервер проекта принимает TCP-пакеты трекеров только в локальной сети. С обычной мобильной SIM-карты этот адрес недоступен. На своём сервере включите нужный протокол и обеспечьте доступ от SIM-карты к назначенному адресу и порту по частной сети. Одного HTTPS-доступа к сайту недостаточно. Пока связи нет, оставьте прежний сервер в настройках трекера.",
              "Сервер проєкту зараз приймає TCP-пакети трекерів лише в локальній мережі. Зі звичайної мобільної SIM-картки ця адреса недоступна. На власному сервері ввімкніть потрібний протокол і забезпечте доступ від SIM-картки до призначеної адреси й порту через приватну мережу. Самого HTTPS-доступу до сайту недостатньо. Поки зв’язку немає, залиште попередній сервер у налаштуваннях трекера.",
              "Der aktuelle Projektserver nimmt TCP-Verkehr von Trackern nur im lokalen Netz an. Eine normale Mobilfunk-SIM erreicht ihn nicht. Aktiviere auf deinem eigenen Server das Protokoll und richte eine private Route von der SIM zum zugewiesenen Host und Port ein. Die HTTPS-Website allein kann diese Pakete nicht empfangen. Lass den Tracker beim bisherigen Dienst, bis eine Verbindung funktioniert."), ""),
            (("Prepare your tracker", "Подготовьте трекер", "Підготуйте трекер", "Tracker vorbereiten"),
             ("Check the exact model and firmware against the manual. You need permission to change the destination, a SIM with SMS and mobile data, and the phone authorized to send commands. Save the original server, port, transport and APN. Changing the server can stop reports to your existing service. Keep the manufacturer’s firmware.",
              "Сверьте модель и версию прошивки с инструкцией. Убедитесь, что вам разрешено менять адрес сервера. Нужны SIM-карта с SMS и интернетом и телефон, с которого трекер принимает команды. Сохраните прежний адрес, порт, протокол и APN. При смене сервера данные могут перестать поступать в прежний сервис. Оставьте заводскую прошивку.",
              "Звірте модель і версію прошивки з інструкцією. Переконайтеся, що вам дозволено змінювати адресу сервера. Потрібні SIM-картка з SMS та інтернетом і телефон, з якого трекер приймає команди. Збережіть попередню адресу, порт, протокол і APN. Після зміни сервера дані можуть перестати надходити до попереднього сервісу. Залиште заводську прошивку.",
              "Prüfe Modell und Firmware anhand der Anleitung. Du brauchst die Erlaubnis, das Ziel zu ändern, eine SIM mit SMS und mobilen Daten sowie das für Befehle autorisierte Telefon. Sichere bisherigen Server, Port, Transportprotokoll und APN. Nach dem Serverwechsel können Meldungen an den bisherigen Dienst ausbleiben. Behalte die Firmware des Herstellers."), ""),
            (("Open the setup wizard", "Откройте мастер добавления", "Відкрийте майстер додавання", "Einrichtungsassistenten öffnen"),
             ("Sign in to your server. In the web app, open Choose tracker on the map, then Add tracker. For your first tracker, use the button on the empty map. Choose Third-party tracker and the exact model. In Android builds with the wizard, open Devices, tap + and select the model. The GitHub Pages demo uses sample data only.",
              "Войдите в свой аккаунт на сервере. На карте в браузере откройте «Выбрать трекер» → «Добавить трекер». Для первого устройства кнопка есть прямо на карте. Выберите «Сторонний трекер» и точную модель. В версии Android с мастером откройте «Устройства», нажмите «+» и выберите модель. Демо на GitHub Pages работает только с примерами.",
              "Увійдіть у свій обліковий запис на сервері. На карті в браузері відкрийте «Вибрати трекер» → «Додати трекер». Для першого пристрою кнопка є на самій карті. Виберіть «Сторонній трекер» і точну модель. У версії Android з майстром відкрийте «Пристрої», натисніть «+» і виберіть модель. Демо на GitHub Pages працює лише з прикладами.",
              "Melde dich an deinem Server an. Öffne in der Web-App auf der Karte Tracker auswählen und dann Tracker hinzufügen. Für den ersten Tracker nutze die Schaltfläche auf der leeren Karte. Wähle Drittanbieter-Tracker und das genaue Modell. Öffne in Android-Versionen mit Assistenten Geräte, tippe auf + und wähle das Modell. Die GitHub-Pages-Demo nutzt nur Beispieldaten."), ""),
            (("Add it to your account", "Добавьте устройство в свой аккаунт", "Додайте пристрій до свого облікового запису", "Zum Konto hinzufügen"),
             ("Enter the 15-digit IMEI from the label or send the identification command to the tracker’s SIM and paste the reply. Check the IMEI, enter a name and confirm. The server assigns a host and TCP port to this device. Keep these details and SMS replies private.",
              "Введите 15 цифр IMEI с наклейки или отправьте команду из мастера на номер SIM-карты трекера и вставьте ответ. Сверьте IMEI, укажите название и подтвердите добавление. Сервер назначит устройству адрес и TCP-порт. Не публикуйте эти данные и ответы на SMS.",
              "Введіть 15 цифр IMEI з наліпки або надішліть команду з майстра на номер SIM-картки трекера й вставте відповідь. Звірте IMEI, вкажіть назву та підтвердьте додавання. Сервер призначить пристрою адресу й TCP-порт. Не публікуйте ці дані та відповіді на SMS.",
              "Gib die 15-stellige IMEI vom Etikett ein oder sende den Identifikationsbefehl an die SIM des Trackers und füge die Antwort ein. Prüfe die IMEI, gib einen Namen ein und bestätige. Der Server weist diesem Gerät einen Host und TCP-Port zu. Halte diese Angaben und SMS-Antworten privat."), ""),
            (("Send one command at a time", "Отправляйте по одной команде", "Надсилайте по одній команді", "Jeweils einen Befehl senden"),
             ("If mobile data already works, leave APN blank. Start SMS setup. In the browser, copy the command exactly, including leading spaces. Send it from your phone and enter the reply in the wizard. Continue only after the reply passes the check. On Android, you can confirm each SMS in the app if permissions allow. For Eco5 with a domain name, use Device Center instead.",
              "Если интернет уже работает, оставьте APN пустым. Нажмите «Начать настройку по SMS». В браузере копируйте команду вместе с начальными пробелами. Отправьте её с телефона и введите ответ в мастере. Дождитесь успешной проверки перед следующей командой. На Android с нужными разрешениями можно подтверждать отправку каждой SMS в приложении. Для Eco5 с доменным именем настройте подключение в Device Center.",
              "Якщо інтернет уже працює, залиште APN порожнім. Натисніть «Почати налаштування через SMS». У браузері копіюйте команду разом із початковими пробілами. Надішліть її з телефону та введіть відповідь у майстрі. Дочекайтеся успішної перевірки перед наступною командою. На Android із потрібними дозволами можна підтверджувати надсилання кожної SMS у застосунку. Для Eco5 з доменним іменем налаштуйте підключення в Device Center.",
              "Wenn mobile Daten bereits funktionieren, lass APN leer. Starte die SMS-Einrichtung. Kopiere im Browser den Befehl exakt mit allen führenden Leerzeichen. Sende ihn vom Telefon und gib die Antwort im Assistenten ein. Fahre erst nach erfolgreicher Prüfung fort. Auf Android kannst du jede SMS bei passenden Berechtigungen in der App bestätigen. Nutze für Eco5 mit Domainnamen Device Center."), ""),
            (("Verify a fresh position", "Проверьте новую точку на карте", "Перевірте нову точку на карті", "Neue Position prüfen"),
             ("Compare the returned host, port and TCP mode with the wizard. Take the tracker outdoors and choose Check for GPS data. Check that the time is later than setup and the location is correct. If no point arrives, check the SIM, coverage and TCP route. Restore the saved settings if you need to resume the old service.",
              "Сверьте адрес, порт и режим TCP в ответе с данными мастера. Вынесите трекер на улицу и нажмите «Проверить приём GPS». Убедитесь, что точка получена после настройки и координаты верны. Если точки нет, проверьте SIM-карту, покрытие сети и доступ к TCP-порту. Чтобы вернуться к прежнему сервису, восстановите сохранённые настройки.",
              "Звірте адресу, порт і режим TCP у відповіді з даними майстра. Винесіть трекер надвір і натисніть «Перевірити приймання GPS». Переконайтеся, що точку отримано після налаштування й координати правильні. Якщо точки немає, перевірте SIM-картку, покриття мережі та доступ до TCP-порту. Щоб повернутися до попереднього сервісу, відновіть збережені налаштування.",
              "Vergleiche Host, Port und TCP-Modus in der Antwort mit dem Assistenten. Bring den Tracker ins Freie und wähle GPS-Daten prüfen. Prüfe, ob die Zeit nach der Einrichtung liegt und der Standort stimmt. Falls kein Punkt ankommt, prüfe SIM, Netzabdeckung und TCP-Route. Stelle die gespeicherten Einstellungen wieder her, wenn du den alten Dienst weiter nutzen möchtest."), ""),
        ],
    ),
}

EXPERIMENTAL = ("Experimental support", "Экспериментальная поддержка", "Експериментальна підтримка", "Experimentelle Unterstützung")
SETUP_LINK = ("How to add a tracker", "Как добавить трекер", "Як додати трекер", "Tracker hinzufügen")
MODEL_TITLE = ("Models and test status", "Модели и статус проверки", "Моделі та стан перевірки", "Modelle und Prüfstatus")
UNTESTED = ("Awaiting hardware test", "На устройстве не проверено", "На пристрої не перевірено", "Hardwaretest steht aus")
MODEL_NOTE = (
    "Select a model to open its manual. As we test physical trackers, we will mark the models that work and list the firmware version and functions we verified.",
    "Нажмите на модель, чтобы открыть инструкцию. По мере испытаний на реальных трекерах мы будем отмечать модели, которые точно работают, и указывать версию прошивки и проверенные функции.",
    "Натисніть на модель, щоб відкрити інструкцію. Після випробувань на реальних трекерах ми позначатимемо моделі, які точно працюють, і вказуватимемо версію прошивки та перевірені функції.",
    "Wähle ein Modell, um seine Anleitung zu öffnen. Nach Tests an echten Trackern markieren wir funktionierende Modelle und nennen die geprüfte Firmware-Version und die getesteten Funktionen.",
)
MODEL_INFO = {
    "teltonika": ("Teltonika · Codec 8 / 8 Extended", (
        "Keep both leading spaces if SMS credentials are blank. The FMC650 wizard reads each setting separately.",
        "Если логин и пароль для SMS пустые, сохраните два пробела в начале команды. Для FMC650 мастер запрашивает каждый параметр отдельно.",
        "Якщо логін і пароль для SMS порожні, збережіть два пробіли на початку команди. Для FMC650 майстер запитує кожен параметр окремо.",
        "Bei leeren SMS-Zugangsdaten beide führenden Leerzeichen beibehalten. Der FMC650-Assistent fragt jede Einstellung einzeln ab.")),
    "2g": ("Teltonika · Codec 8 / 8 Extended", (
        "Check that the operator still provides 2G coverage in your area.",
        "Уточните у оператора, есть ли в вашем регионе покрытие 2G.",
        "Уточніть в оператора, чи є у вашому регіоні покриття 2G.",
        "Prüfe, ob dein Anbieter in deiner Region noch 2G-Abdeckung bietet.")),
    "wake_window": ("Teltonika · Codec 8 / 8 Extended", (
        "Send commands while the modem is awake. Replies can be delayed between reports.",
        "Отправляйте команды, пока модем активен. Между сеансами связи ответ может задержаться.",
        "Надсилайте команди, поки модем активний. Між сеансами зв’язку відповідь може затриматися.",
        "Sende Befehle, solange das Modem wach ist. Zwischen Meldungen können Antworten verzögert eintreffen.")),
    "authorized_utc": ("GT06", (
        "Use the authorized phone and set the tracker clock to UTC. Check local 2G coverage for GT06N.",
        "Отправляйте команды с разрешённого номера. Установите время UTC. Для GT06N проверьте покрытие 2G.",
        "Надсилайте команди з дозволеного номера. Установіть час UTC. Для GT06N перевірте покриття 2G.",
        "Nutze das autorisierte Telefon und stelle die Tracker-Uhr auf UTC. Prüfe für GT06N die lokale 2G-Abdeckung.")),
    "device_center": ("Ruptela · 0x01 / 0x44", (
        "The SMS wizard needs an IPv4 address. Use Device Center for a domain name.",
        "Для настройки по SMS нужен адрес IPv4. Для домена используйте Device Center.",
        "Для налаштування через SMS потрібна адреса IPv4. Для домену використовуйте Device Center.",
        "Der SMS-Assistent benötigt eine IPv4-Adresse. Nutze für einen Domainnamen Device Center.")),
}

MODELS = (
    ("Teltonika", "FMC920", "teltonika", "https://wiki.teltonika-gps.com/view/FMC920_First_Start"),
    ("Teltonika", "FMC130", "teltonika", "https://wiki.teltonika-gps.com/view/FMC130_First_Start"),
    ("Teltonika", "FMC125", "teltonika", "https://wiki.teltonika-gps.com/view/FMC125_First_Start"),
    ("Teltonika", "FMC150", "teltonika", "https://wiki.teltonika-gps.com/view/FMC150_First_Start"),
    ("Teltonika", "FMC650", "teltonika", "https://wiki.teltonika-gps.com/view/FMC650_First_Start"),
    ("Teltonika", "FMC003", "teltonika", "https://wiki.teltonika-gps.com/view/FMC003_First_Start"),
    ("Teltonika", "FMC230", "teltonika", "https://wiki.teltonika-gps.com/view/FMC230_First_Start"),
    ("Teltonika", "FMC880", "teltonika", "https://wiki.teltonika-gps.com/view/FMC880_First_Start"),
    ("Teltonika", "FMC234", "teltonika", "https://wiki.teltonika-gps.com/view/FMC234_First_Start"),
    ("Teltonika", "TAT240", "wake_window", "https://wiki.teltonika-gps.com/view/TAT240_First_Start"),
    ("Teltonika", "FMB920", "2g", "https://wiki.teltonika-gps.com/view/FMB920_First_Start"),
    ("Teltonika", "FMB125", "2g", "https://wiki.teltonika-gps.com/view/FMB125_First_Start"),
    ("Teltonika", "FMB120", "2g", "https://wiki.teltonika-gps.com/view/FMB120_First_Start"),
    ("Teltonika", "FMB130", "2g", "https://wiki.teltonika-gps.com/view/FMB130_First_Start"),
    ("Concox", "GT06N", "authorized_utc", "https://www.manualslib.com/manual/922101/Concox-Gt06n.html?page=9"),
    ("Jimi IoT", "JM-VL03", "authorized_utc", "https://manuals.plus/m/4c26307648ebbcf70ad0d2d6f2a2746cf380cf10aa154c6f3554c49dc78eb944"),
    ("Ruptela", "Eco5", "device_center", "https://doc.ruptela.com/resources/Storage/tracking-devices-publication/PDF/Device%20Center%20User%20Manual.pdf#page=27"),
)

RELATED = {
    "server": (
        "Third-party trackers need separate TCP listeners. Enable the protocol on a private network. These packets are unencrypted and an IMEI can be spoofed. The HTTPS proxy only serves the app and native trackers.",
        "Сторонним трекерам нужны отдельные TCP-порты. Включайте нужный протокол в частной сети. Пакеты не зашифрованы, а IMEI можно подменить. HTTPS-прокси обслуживает приложение и трекеры Spurenleser.",
        "Стороннім трекерам потрібні окремі TCP-порти. Вмикайте потрібний протокол у приватній мережі. Пакети не зашифровано, а IMEI можна підмінити. HTTPS-проксі обслуговує застосунок і трекери Spurenleser.",
        "Drittanbieter-Tracker benötigen separate TCP-Listener. Aktiviere das Protokoll in einem privaten Netz. Die Pakete sind unverschlüsselt und eine IMEI lässt sich fälschen. Der HTTPS-Proxy bedient die App und eigene Tracker."),
    "web": (
        "On the map, open Choose tracker → Add tracker. The wizard shows one SMS at a time. Send it from your phone and paste the reply. The browser checks the text locally.",
        "На карте откройте «Выбрать трекер» → «Добавить трекер». Мастер показывает по одной SMS. Отправьте её с телефона и вставьте ответ. Браузер проверит текст локально.",
        "На карті відкрийте «Вибрати трекер» → «Додати трекер». Майстер показує по одній SMS. Надішліть її з телефону та вставте відповідь. Браузер перевірить текст локально.",
        "Öffne auf der Karte Tracker auswählen → Tracker hinzufügen. Der Assistent zeigt jeweils eine SMS. Sende sie vom Telefon und füge die Antwort ein. Der Browser prüft den Text lokal."),
    "tracker": (
        "These flashing instructions apply only to Spurenleser boards. Keep the original firmware on third-party trackers.",
        "Эта инструкция по прошивке подходит только для плат Spurenleser. На сторонних трекерах оставьте прошивку производителя.",
        "Ця інструкція з прошивання підходить лише для плат Spurenleser. На сторонніх трекерах залиште прошивку виробника.",
        "Diese Flash-Anleitung gilt nur für Spurenleser-Platinen. Behalte bei Drittanbieter-Trackern die Original-Firmware."),
    "android": (
        "In builds with the setup wizard, open Devices and tap +. Choose Bluetooth or SMS for Spurenleser, or select a third-party model. If SMS permissions are unavailable, send the message yourself and enter the reply.",
        "В сборках с мастером откройте «Устройства» и нажмите «+». Для Spurenleser выберите Bluetooth или SMS, для стороннего трекера выберите модель. Если разрешения на SMS недоступны, отправьте сообщение сами и введите ответ.",
        "У збірках із майстром відкрийте «Пристрої» та натисніть «+». Для Spurenleser виберіть Bluetooth або SMS, для стороннього трекера виберіть модель. Якщо дозволи на SMS недоступні, надішліть повідомлення самі й введіть відповідь.",
        "Öffne in Versionen mit Einrichtungsassistent Geräte und tippe auf +. Wähle für Spurenleser Bluetooth oder SMS oder wähle ein Drittanbieter-Modell. Falls SMS-Berechtigungen fehlen, sende die Nachricht selbst und gib die Antwort ein."),
}

BOARD_ADVICE = {
    "t-sim7000g": (
        ("Recommended for new trackers", "Рекомендуем для новых трекеров",
         "Рекомендуємо для нових трекерів", "Für neue Tracker empfohlen"),
        ("Before buying, check whether your carrier offers LTE-M or NB-IoT where you plan to use the tracker. If you need SMS, check GSM coverage too.",
         "Перед покупкой узнайте, есть ли у оператора покрытие LTE-M или NB-IoT там, где будет работать трекер. Если нужны SMS, проверьте и покрытие GSM.",
         "Перед купівлею дізнайтеся, чи є в оператора покриття LTE-M або NB-IoT там, де працюватиме трекер. Якщо потрібні SMS, перевірте й покриття GSM.",
         "Prüfe vor dem Kauf, ob dein Anbieter am Einsatzort LTE-M oder NB-IoT anbietet. Für SMS brauchst du dort auch GSM-Empfang."),
    ),
    "t-call-a7670e": (
        ("Not recommended for GPS tracking", "Не рекомендуем для GPS-трекера",
         "Не рекомендуємо для GPS-трекера", "Für GPS-Tracking nicht empfohlen"),
        ("In our tests, GPS drift added kilometres to the recorded distance while the tracker stayed in one place. With a weak signal, it sometimes took several minutes to get a fix.",
         "В наших тестах из-за скачков координат трекер насчитывал километры пробега, стоя на месте. При слабом сигнале GPS он иногда несколько минут не мог определить своё положение.",
         "Під час наших тестів через стрибки координат трекер нараховував кілометри пробігу, стоячи на місці. За слабкого сигналу GPS він іноді кілька хвилин не міг визначити своє положення.",
         "In unseren Tests schwankte die GPS-Position so stark, dass der Tracker im Stillstand mehrere Kilometer Strecke aufzeichnete. Bei schwachem Empfang dauerte die Positionsbestimmung manchmal mehrere Minuten."),
    ),
}

BOARD_SPECS = (
    (("Flash memory", "Флеш-память", "Флешпам’ять", "Flash-Speicher"),
     ("16 MiB", "16 МиБ", "16 МіБ", "16 MiB"),
     ("4 MiB", "4 МиБ", "4 МіБ", "4 MiB")),
    (("Mobile network", "Мобильная сеть", "Мобільна мережа", "Mobilfunk"),
     ("LTE-M or NB-IoT with GSM fallback. SMS requires GSM.",
      "LTE-M или NB-IoT с переходом на GSM. Для SMS нужен GSM.",
      "LTE-M або NB-IoT з переходом на GSM. Для SMS потрібен GSM.",
      "LTE-M oder NB-IoT mit GSM als Rückfalloption. SMS erfordert GSM."),
     ("The modem automatically selects LTE or GSM.",
      "Модем автоматически выбирает LTE или GSM.",
      "Модем автоматично вибирає LTE або GSM.",
      "Das Modem wählt automatisch LTE oder GSM.")),
    (("Power", "Питание", "Живлення", "Stromversorgung"),
     ("USB or battery. The tracker can sleep between fixes and report battery level.",
      "USB или аккумулятор. Трекер может засыпать между замерами и передавать уровень заряда.",
      "USB або акумулятор. Трекер може засинати між вимірами й передавати рівень заряду.",
      "USB oder Akku. Der Tracker kann zwischen Messungen schlafen und den Akkustand melden."),
     ("External power only. The firmware runs continuously without battery monitoring.",
      "Только внешнее питание. Прошивка работает без глубокого сна и контроля заряда.",
      "Лише зовнішнє живлення. Прошивка працює без глибокого сну й контролю заряду.",
      "Nur externe Versorgung. Die Firmware läuft ohne Tiefschlaf und Akkumessung.")),
    (("Offline log", "Журнал без связи", "Журнал без зв’язку", "Offline-Speicher"),
     ("microSD or internal flash", "microSD или внутренняя память", "microSD або внутрішня пам’ять", "microSD oder interner Flash"),
     ("Internal flash only", "Только внутренняя память", "Лише внутрішня пам’ять", "Nur interner Flash")),
    (("Installation", "Установка", "Встановлення", "Installation"),
     ("Check for the 20200415 marking. Connect via USB and open the installer in desktop Chrome or Edge.",
      "Найдите маркировку 20200415. Подключите плату по USB и откройте установщик в Chrome или Edge на компьютере.",
      "Знайдіть маркування 20200415. Підключіть плату через USB і відкрийте інсталятор у Chrome або Edge на комп’ютері.",
      "Prüfe die Kennzeichnung 20200415. Verbinde die Platine per USB und öffne das Installationsprogramm in Chrome oder Edge am Computer."),
     ("Check the V1.0 marking and open the USB installer in desktop Chrome or Edge. V1.1 uses different pins and is unsupported.",
      "Найдите маркировку V1.0. Откройте USB-установщик в Chrome или Edge на компьютере. У V1.1 другая распиновка, эта прошивка ей не подходит.",
      "Знайдіть маркування V1.0. Відкрийте USB-інсталятор у Chrome або Edge на комп’ютері. У V1.1 інше призначення контактів, ця прошивка їй не підходить.",
      "Prüfe die Kennzeichnung V1.0 und öffne den USB-Installer in Chrome oder Edge am Computer. V1.1 hat eine andere Pinbelegung und wird nicht unterstützt.")),
)

BOARD_ACTION = ("Open USB installer", "Открыть USB-установщик", "Відкрити USB-інсталятор", "USB-Installer öffnen")
BOARD_PHOTOS = ("Photos", "Фото", "Фото", "Fotos")

ENCLOSURE_TITLE = (
    "Download enclosure files", "Скачать модели корпуса",
    "Завантажити моделі корпусу", "Gehäusedateien herunterladen",
)
ENCLOSURE_FIT = (
    ("Printed and assembled with an 18650 cell.",
     "Корпус напечатали и собрали с аккумулятором 18650.",
     "Корпус надрукували й зібрали з акумулятором 18650.",
     "Gehäuse gedruckt und mit einem 18650-Akku montiert."),
    ("V6 fits a 111 × 20 mm antenna. Fit checked in CAD only.",
     "V6 для антенны 111 × 20 мм. Посадку проверили только в CAD.",
     "V6 для антени 111 × 20 мм. Посадку перевірили лише в CAD.",
     "V6 für eine 111 × 20 mm große Antenne. Passform nur im CAD geprüft."),
)
