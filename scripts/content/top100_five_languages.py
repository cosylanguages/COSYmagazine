#!/usr/bin/env python3
"""Give the Top 100 master list the same five-language table the Top 10 verbs carry.

The verb guide prints one row per verb with the Russian, English, French, Italian and
Greek forms side by side. The master list gets the same treatment: one row per chain,
same relation symbols (↔ pair, ≠ opposite, ➔ sequence), so a reader can move from the
semantic card to the actual word in any of the five languages.

Appends three blocks (heading, intro, table) to each edition and replaces them on a
second run.
"""
import json
import re
from pathlib import Path

ROWS = [
    # en, fr, it, ru, el
    ('Hello ↔ Goodbye', 'Bonjour ↔ Au revoir', 'Ciao ↔ Arrivederci', 'Привет ↔ До свидания', 'Γεια ↔ Αντίο'),
    ('Please ↔ Thank you', 'S’il vous plaît ↔ Merci', 'Per favore ↔ Grazie', 'Пожалуйста ↔ Спасибо', 'Παρακαλώ ↔ Ευχαριστώ'),
    ('Yes ≠ No', 'Oui ≠ Non', 'Sì ≠ No', 'Да ≠ Нет', 'Ναι ≠ Όχι'),
    ('Ask ↔ Answer', 'Demander ↔ Répondre', 'Chiedere ↔ Rispondere', 'Спросить ↔ Ответить', 'Ρωτώ ↔ Απαντώ'),
    ('Listen ↔ Speak', 'Écouter ↔ Parler', 'Ascoltare ↔ Parlare', 'Слушать ↔ Говорить', 'Ακούω ↔ Μιλώ'),
    ('Read ↔ Write', 'Lire ↔ Écrire', 'Leggere ↔ Scrivere', 'Читать ↔ Писать', 'Διαβάζω ↔ Γράφω'),
    ('Call ➔ Talk ➔ Hang up', 'Appeler ➔ Parler ➔ Raccrocher', 'Chiamare ➔ Parlare ➔ Riagganciare', 'Звонить ➔ Говорить ➔ Положить трубку', 'Καλώ ➔ Μιλώ ➔ Κλείνω'),
    ('Open ➔ Type ➔ Send', 'Ouvrir ➔ Écrire ➔ Envoyer', 'Aprire ➔ Scrivere ➔ Inviare', 'Открыть ➔ Набрать ➔ Отправить', 'Ανοίγω ➔ Γράφω ➔ Στέλνω'),
    ('Turn on ≠ Turn off', 'Allumer ≠ Éteindre', 'Accendere ≠ Spegnere', 'Включить ≠ Выключить', 'Ανάβω ≠ Σβήνω'),
    ('Who ➔ What ➔ Where ➔ When ➔ Why', 'Qui ➔ Quoi ➔ Où ➔ Quand ➔ Pourquoi', 'Chi ➔ Cosa ➔ Dove ➔ Quando ➔ Perché', 'Кто ➔ Что ➔ Где ➔ Когда ➔ Почему', 'Ποιος ➔ Τι ➔ Πού ➔ Πότε ➔ Γιατί'),
    ('Me ➔ You ➔ Us', 'Moi ➔ Toi ➔ Nous', 'Io ➔ Tu ➔ Noi', 'Я ➔ Ты ➔ Мы', 'Εγώ ➔ Εσύ ➔ Εμείς'),
    ('Boy ➔ Man', 'Garçon ➔ Homme', 'Ragazzo ➔ Uomo', 'Мальчик ➔ Мужчина', 'Αγόρι ➔ Άντρας'),
    ('Girl ➔ Woman', 'Fille ➔ Femme', 'Ragazza ➔ Donna', 'Девочка ➔ Женщина', 'Κορίτσι ➔ Γυναίκα'),
    ('Man ↔ Woman', 'Homme ↔ Femme', 'Uomo ↔ Donna', 'Мужчина ↔ Женщина', 'Άντρας ↔ Γυναίκα'),
    ('Baby ➔ Child ➔ Adult', 'Bébé ➔ Enfant ➔ Adulte', 'Neonato ➔ Bambino ➔ Adulto', 'Младенец ➔ Ребёнок ➔ Взрослый', 'Μωρό ➔ Παιδί ➔ Ενήλικας'),
    ('Young ≠ Old', 'Jeune ≠ Vieux', 'Giovane ≠ Vecchio', 'Молодой ≠ Старый', 'Νέος ≠ Γέρος'),
    ('Husband ↔ Wife', 'Mari ↔ Femme', 'Marito ↔ Moglie', 'Муж ↔ Жена', 'Ο σύζυγος ↔ Η σύζυγος'),
    ('Brother ↔ Sister', 'Frère ↔ Sœur', 'Fratello ↔ Sorella', 'Брат ↔ Сестра', 'Αδερφός ↔ Αδερφή'),
    ('Grandparents ➔ Parents ➔ Children', 'Grands-parents ➔ Parents ➔ Enfants', 'Nonni ➔ Genitori ➔ Figli', 'Бабушка и дедушка ➔ Родители ➔ Дети', 'Παππούδες ➔ Γονείς ➔ Παιδιά'),
    ('Friend ≠ Stranger', 'Ami ≠ Inconnu', 'Amico ≠ Sconosciuto', 'Друг ≠ Незнакомец', 'Φίλος ≠ Άγνωστος'),
    ('Before ➔ Now ➔ After', 'Avant ➔ Maintenant ➔ Après', 'Prima ➔ Adesso ➔ Dopo', 'До ➔ Сейчас ➔ После', 'Πριν ➔ Τώρα ➔ Μετά'),
    ('Morning ➔ Afternoon ➔ Evening ➔ Night', 'Matin ➔ Après-midi ➔ Soir ➔ Nuit', 'Mattina ➔ Pomeriggio ➔ Sera ➔ Notte', 'Утро ➔ День ➔ Вечер ➔ Ночь', 'Πρωί ➔ Απόγευμα ➔ Βράδυ ➔ Νύχτα'),
    ('Yesterday ➔ Today ➔ Tomorrow', 'Hier ➔ Aujourd’hui ➔ Demain', 'Ieri ➔ Oggi ➔ Domani', 'Вчера ➔ Сегодня ➔ Завтра', 'Χθες ➔ Σήμερα ➔ Αύριο'),
    ('Minute ➔ Hour ➔ Day', 'Minute ➔ Heure ➔ Jour', 'Minuto ➔ Ora ➔ Giorno', 'Минута ➔ Час ➔ День', 'Λεπτό ➔ Ώρα ➔ Μέρα'),
    ('Weekday ➔ Weekend', 'Jour de semaine ➔ Week-end', 'Giorno feriale ➔ Fine settimana', 'Будни ➔ Выходные', 'Καθημερινή ➔ Σαββατοκύριακο'),
    ('Spring ➔ Summer ➔ Autumn ➔ Winter', 'Printemps ➔ Été ➔ Automne ➔ Hiver', 'Primavera ➔ Estate ➔ Autunno ➔ Inverno', 'Весна ➔ Лето ➔ Осень ➔ Зима', 'Άνοιξη ➔ Καλοκαίρι ➔ Φθινόπωρο ➔ Χειμώνας'),
    ('Past ➔ Present ➔ Future', 'Passé ➔ Présent ➔ Futur', 'Passato ➔ Presente ➔ Futuro', 'Прошлое ➔ Настоящее ➔ Будущее', 'Παρελθόν ➔ Παρόν ➔ Μέλλον'),
    ('First ➔ Next ➔ Last', 'Premier ➔ Ensuite ➔ Dernier', 'Primo ➔ Poi ➔ Ultimo', 'Первый ➔ Потом ➔ Последний', 'Πρώτος ➔ Έπειτα ➔ Τελευταίος'),
    ('Slow ➔ Normal ➔ Fast', 'Lent ➔ Normal ➔ Rapide', 'Lento ➔ Normale ➔ Veloce', 'Медленно ➔ Обычно ➔ Быстро', 'Αργά ➔ Κανονικά ➔ Γρήγορα'),
    ('Always ➔ Sometimes ➔ Never', 'Toujours ➔ Parfois ➔ Jamais', 'Sempre ➔ A volte ➔ Mai', 'Всегда ➔ Иногда ➔ Никогда', 'Πάντα ➔ Μερικές φορές ➔ Ποτέ'),
    ('Wake up ➔ Get up', 'Se réveiller ➔ Se lever', 'Svegliarsi ➔ Alzarsi', 'Проснуться ➔ Встать', 'Ξυπνώ ➔ Σηκώνομαι'),
    ('Wash ➔ Brush teeth', 'Se laver ➔ Se brosser les dents', 'Lavarsi ➔ Lavarsi i denti', 'Мыться ➔ Чистить зубы', 'Πλένομαι ➔ Βουρτσίζω τα δόντια'),
    ('Put on ≠ Take off', 'Mettre ≠ Enlever', 'Indossare ≠ Togliere', 'Надеть ≠ Снять', 'Φοράω ≠ Βγάζω'),
    ('Start work ➔ Break ➔ Finish work', 'Commencer ➔ Pause ➔ Finir', 'Iniziare ➔ Pausa ➔ Finire', 'Начать работу ➔ Перерыв ➔ Закончить', 'Ξεκινώ ➔ Διάλειμμα ➔ Τελειώνω'),
    ('Go home ➔ Relax', 'Rentrer ➔ Se détendre', 'Tornare a casa ➔ Rilassarsi', 'Пойти домой ➔ Отдохнуть', 'Πάω σπίτι ➔ Χαλαρώνω'),
    ('Sleep ≠ Wake up', 'Dormir ≠ Se réveiller', 'Dormire ≠ Svegliarsi', 'Спать ≠ Проснуться', 'Κοιμάμαι ≠ Ξυπνώ'),
    ('Start ≠ Stop', 'Commencer ≠ Arrêter', 'Iniziare ≠ Fermare', 'Начать ≠ Остановить', 'Ξεκινώ ≠ Σταματώ'),
    ('Open ≠ Close', 'Ouvrir ≠ Fermer', 'Aprire ≠ Chiudere', 'Открыть ≠ Закрыть', 'Ανοίγω ≠ Κλείνω'),
    ('Clean ≠ Dirty', 'Propre ≠ Sale', 'Pulito ≠ Sporco', 'Чисто ≠ Грязно', 'Καθαρό ≠ Βρόμικο'),
    ('Dry ≠ Wet', 'Sec ≠ Mouillé', 'Asciutto ≠ Bagnato', 'Сухо ≠ Мокро', 'Στεγνό ≠ Βρεγμένο'),
    ('House ↔ Apartment', 'Maison ↔ Appartement', 'Casa ↔ Appartamento', 'Дом ↔ Квартира', 'Σπίτι ↔ Διαμέρισμα'),
    ('Door ➔ Living room ➔ Bedroom', 'Porte ➔ Salon ➔ Chambre', 'Porta ➔ Soggiorno ➔ Camera', 'Дверь ➔ Гостиная ➔ Спальня', 'Πόρτα ➔ Σαλόνι ➔ Κρεβατοκάμαρα'),
    ('Kitchen ➔ Dining room', 'Cuisine ➔ Salle à manger', 'Cucina ➔ Sala da pranzo', 'Кухня ➔ Столовая', 'Κουζίνα ➔ Τραπεζαρία'),
    ('Inside ≠ Outside', 'Dedans ≠ Dehors', 'Dentro ≠ Fuori', 'Внутри ≠ Снаружи', 'Μέσα ≠ Έξω'),
    ('Table ↔ Chair', 'Table ↔ Chaise', 'Tavolo ↔ Sedia', 'Стол ↔ Стул', 'Τραπέζι ↔ Καρέκλα'),
    ('Bed ➔ Sleep', 'Lit ➔ Dormir', 'Letto ➔ Dormire', 'Кровать ➔ Спать', 'Κρεβάτι ➔ Κοιμάμαι'),
    ('Key ➔ Lock', 'Clé ➔ Serrure', 'Chiave ➔ Serratura', 'Ключ ➔ Замок', 'Κλειδί ➔ Κλειδαριά'),
    ('Window ↔ Door', 'Fenêtre ↔ Porte', 'Finestra ↔ Porta', 'Окно ↔ Дверь', 'Παράθυρο ↔ Πόρτα'),
    ('Floor ≠ Ceiling', 'Sol ≠ Plafond', 'Pavimento ≠ Soffitto', 'Пол ≠ Потолок', 'Πάτωμα ≠ Ταβάνι'),
    ('Light ≠ Dark', 'Lumière ≠ Obscurité', 'Luce ≠ Buio', 'Свет ≠ Темнота', 'Φως ≠ Σκοτάδι'),
    ('Hungry ➔ Eat ➔ Full', 'Faim ➔ Manger ➔ Rassasié', 'Fame ➔ Mangiare ➔ Sazio', 'Голодный ➔ Есть ➔ Сытый', 'Πεινασμένος ➔ Τρώω ➔ Χορτάτος'),
    ('Breakfast ➔ Lunch ➔ Dinner', 'Petit-déjeuner ➔ Déjeuner ➔ Dîner', 'Colazione ➔ Pranzo ➔ Cena', 'Завтрак ➔ Обед ➔ Ужин', 'Πρωινό ➔ Μεσημεριανό ➔ Βραδινό'),
    ('Cook ➔ Eat ➔ Wash dishes', 'Cuisiner ➔ Manger ➔ Faire la vaisselle', 'Cucinare ➔ Mangiare ➔ Lavare i piatti', 'Готовить ➔ Есть ➔ Мыть посуду', 'Μαγειρεύω ➔ Τρώω ➔ Πλένω τα πιάτα'),
    ('Fruit ↔ Vegetable', 'Fruit ↔ Légume', 'Frutta ↔ Verdura', 'Фрукт ↔ Овощ', 'Φρούτο ↔ Λαχανικό'),
    ('Meat ↔ Fish', 'Viande ↔ Poisson', 'Carne ↔ Pesce', 'Мясо ↔ Рыба', 'Κρέας ↔ Ψάρι'),
    ('Hot ≠ Cold', 'Chaud ≠ Froid', 'Caldo ≠ Freddo', 'Горячий ≠ Холодный', 'Ζεστό ≠ Κρύο'),
    ('Salt ↔ Sugar', 'Sel ↔ Sucre', 'Sale ↔ Zucchero', 'Соль ↔ Сахар', 'Αλάτι ↔ Ζάχαρη'),
    ('Sweet ≠ Sour', 'Sucré ≠ Acide', 'Dolce ≠ Acido', 'Сладкий ≠ Кислый', 'Γλυκό ≠ Ξινό'),
    ('Coffee ↔ Tea', 'Café ↔ Thé', 'Caffè ↔ Tè', 'Кофе ↔ Чай', 'Καφές ↔ Τσάι'),
    ('Wine ↔ Beer', 'Vin ↔ Bière', 'Vino ↔ Birra', 'Вино ↔ Пиво', 'Κρασί ↔ Μπίρα'),
    ('Need ➔ Choose ➔ Buy', 'Besoin ➔ Choisir ➔ Acheter', 'Bisogno ➔ Scegliere ➔ Comprare', 'Нужно ➔ Выбрать ➔ Купить', 'Χρειάζομαι ➔ Διαλέγω ➔ Αγοράζω'),
    ('Supermarket ➔ Market', 'Supermarché ➔ Marché', 'Supermercato ➔ Mercato', 'Супермаркет ➔ Рынок', 'Σούπερ μάρκετ ➔ Αγορά'),
    ('Open ≠ Closed', 'Ouvert ≠ Fermé', 'Aperto ≠ Chiuso', 'Открыто ≠ Закрыто', 'Ανοιχτό ≠ Κλειστό'),
    ('Customer ↔ Cashier', 'Client ↔ Caissier', 'Cliente ↔ Cassiere', 'Покупатель ↔ Продавец', 'Πελάτης ↔ Ταμίας'),
    ('Price ↔ Discount', 'Prix ↔ Remise', 'Prezzo ↔ Sconto', 'Цена ↔ Скидка', 'Τιμή ↔ Έκπτωση'),
    ('Cheap ≠ Expensive', 'Bon marché ≠ Cher', 'Economico ≠ Caro', 'Дёшево ≠ Дорого', 'Φθηνό ≠ Ακριβό'),
    ('Small ≠ Large', 'Petit ≠ Grand', 'Piccolo ≠ Grande', 'Маленький ≠ Большой', 'Μικρό ≠ Μεγάλο'),
    ('Card ↔ Cash', 'Carte ↔ Espèces', 'Carta ↔ Contanti', 'Карта ↔ Наличные', 'Κάρτα ↔ Μετρητά'),
    ('Buy ➔ Pay ➔ Take home', 'Acheter ➔ Payer ➔ Emporter', 'Comprare ➔ Pagare ➔ Portare a casa', 'Купить ➔ Оплатить ➔ Забрать', 'Αγοράζω ➔ Πληρώνω ➔ Παίρνω'),
    ('Earn ➔ Save ➔ Spend', 'Gagner ➔ Économiser ➔ Dépenser', 'Guadagnare ➔ Risparmiare ➔ Spendere', 'Заработать ➔ Накопить ➔ Потратить', 'Κερδίζω ➔ Αποταμιεύω ➔ Ξοδεύω'),
    ('Here ≠ There', 'Ici ≠ Là', 'Qui ≠ Là', 'Здесь ≠ Там', 'Εδώ ≠ Εκεί'),
    ('Near ≠ Far', 'Près ≠ Loin', 'Vicino ≠ Lontano', 'Близко ≠ Далеко', 'Κοντά ≠ Μακριά'),
    ('Left ➔ Straight ➔ Right', 'Gauche ➔ Tout droit ➔ Droite', 'Sinistra ➔ Dritto ➔ Destra', 'Налево ➔ Прямо ➔ Направо', 'Αριστερά ➔ Ευθεία ➔ Δεξιά'),
    ('Map ➔ Location', 'Carte ➔ Lieu', 'Mappa ➔ Luogo', 'Карта ➔ Место', 'Χάρτης ➔ Τοποθεσία'),
    ('Bus ➔ Train ➔ Plane', 'Bus ➔ Train ➔ Avion', 'Autobus ➔ Treno ➔ Aereo', 'Автобус ➔ Поезд ➔ Самолёт', 'Λεωφορείο ➔ Τρένο ➔ Αεροπλάνο'),
    ('Station ➔ Platform', 'Gare ➔ Quai', 'Stazione ➔ Binario', 'Станция ➔ Платформа', 'Σταθμός ➔ Αποβάθρα'),
    ('Ticket ➔ Journey', 'Billet ➔ Voyage', 'Biglietto ➔ Viaggio', 'Билет ➔ Поездка', 'Εισιτήριο ➔ Ταξίδι'),
    ('Arrive ≠ Leave', 'Arriver ≠ Partir', 'Arrivare ≠ Partire', 'Приехать ≠ Уехать', 'Φτάνω ≠ Φεύγω'),
    ('City ≠ Village', 'Ville ≠ Village', 'Città ≠ Villaggio', 'Город ≠ Деревня', 'Πόλη ≠ Χωριό'),
    ('Hotel ↔ Hostel', 'Hôtel ↔ Auberge', 'Hotel ↔ Ostello', 'Отель ↔ Хостел', 'Ξενοδοχείο ↔ Χόστελ'),
    ('Face ➔ Eyes ➔ Nose ➔ Mouth', 'Visage ➔ Yeux ➔ Nez ➔ Bouche', 'Viso ➔ Occhi ➔ Naso ➔ Bocca', 'Лицо ➔ Глаза ➔ Нос ➔ Рот', 'Πρόσωπο ➔ Μάτια ➔ Μύτη ➔ Στόμα'),
    ('Hand ➔ Fingers', 'Main ➔ Doigts', 'Mano ➔ Dita', 'Рука ➔ Пальцы', 'Χέρι ➔ Δάχτυλα'),
    ('Foot ➔ Toes', 'Pied ➔ Orteils', 'Piede ➔ Dita dei piedi', 'Нога ➔ Пальцы ног', 'Πόδι ➔ Δάχτυλα ποδιών'),
    ('Arm ↔ Leg', 'Bras ↔ Jambe', 'Braccio ↔ Gamba', 'Рука ↔ Нога', 'Χέρι ↔ Πόδι'),
    ('Healthy ≠ Sick', 'Sain ≠ Malade', 'Sano ≠ Malato', 'Здоровый ≠ Больной', 'Υγιής ≠ Άρρωστος'),
    ('Pain ➔ Medicine', 'Douleur ➔ Médicament', 'Dolore ➔ Medicina', 'Боль ➔ Лекарство', 'Πόνος ➔ Φάρμακο'),
    ('Fever ➔ Rest ➔ Recover', 'Fièvre ➔ Repos ➔ Guérir', 'Febbre ➔ Riposo ➔ Guarire', 'Жар ➔ Отдых ➔ Выздороветь', 'Πυρετός ➔ Ξεκούραση ➔ Γιατρεύομαι'),
    ('Doctor ➔ Hospital ➔ Pharmacy', 'Médecin ➔ Hôpital ➔ Pharmacie', 'Medico ➔ Ospedale ➔ Farmacia', 'Врач ➔ Больница ➔ Аптека', 'Γιατρός ➔ Νοσοκομείο ➔ Φαρμακείο'),
    ('Sick ➔ Doctor ➔ Medicine', 'Malade ➔ Médecin ➔ Médicament', 'Malato ➔ Medico ➔ Medicina', 'Больной ➔ Врач ➔ Лекарство', 'Άρρωστος ➔ Γιατρός ➔ Φάρμακο'),
    ('Wash hands ➔ Dry hands', 'Se laver les mains ➔ S’essuyer les mains', 'Lavarsi le mani ➔ Asciugarsi le mani', 'Мыть руки ➔ Вытирать руки', 'Πλένω τα χέρια ➔ Σκουπίζω τα χέρια'),
    ('Happy ≠ Sad', 'Heureux ≠ Triste', 'Felice ≠ Triste', 'Радостный ≠ Грустный', 'Χαρούμενος ≠ Λυπημένος'),
    ('Calm ≠ Angry', 'Calme ≠ En colère', 'Calmo ≠ Arrabbiato', 'Спокойный ≠ Злой', 'Ήρεμος ≠ Θυμωμένος'),
    ('Awake ≠ Asleep', 'Éveillé ≠ Endormi', 'Sveglio ≠ Addormentato', 'Проснулся ≠ Спящий', 'Ξύπνιος ≠ Κοιμισμένος'),
    ('Good ≠ Bad', 'Bien ≠ Mal', 'Bene ≠ Male', 'Хорошо ≠ Плохо', 'Καλά ≠ Άσχημα'),
    ('Easy ≠ Difficult', 'Facile ≠ Difficile', 'Facile ≠ Difficile', 'Легко ≠ Трудно', 'Εύκολο ≠ Δύσκολο'),
    ('Big ≠ Small', 'Grand ≠ Petit', 'Grande ≠ Piccolo', 'Большой ≠ Маленький', 'Μεγάλο ≠ Μικρό'),
    ('Short ≠ Tall', 'Petit ≠ Grand', 'Basso ≠ Alto', 'Низкий ≠ Высокий', 'Κοντός ≠ Ψηλός'),
    ('Full ≠ Empty', 'Plein ≠ Vide', 'Pieno ≠ Vuoto', 'Полный ≠ Пустой', 'Γεμάτο ≠ Άδειο'),
    ('Safe ≠ Dangerous', 'Sûr ≠ Dangereux', 'Sicuro ≠ Pericoloso', 'Безопасно ≠ Опасно', 'Ασφαλές ≠ Επικίνδυνο'),
    ('100 words ➔ A1 mastery', '100 mots ➔ niveau A1', '100 parole ➔ livello A1', '100 слов ➔ уровень A1', '100 λέξεις ➔ επίπεδο A1'),
]

ORDER = {'ru': (3, 0, 1, 2, 4), 'fr': (1, 0, 3, 2, 4), 'en': (0, 1, 3, 2, 4)}
ROW_INDEX = {'en': 0, 'fr': 1, 'it': 2, 'ru': 3, 'el': 4}

COPY = {
    'ru': {
        'heading': '100 цепочек в пяти языках',
        'intro': 'Та же карта, что на карточках выше, но словами пяти языков. Стрелки те же: ↔ пара, ≠ противоположность, ➔ последовательность. Русский столбец первый — с него начинается любой другой.',
        'headers': ['Русский', 'Англ.', 'Франц.', 'Итал.', 'Греч.'],
    },
    'fr': {
        'heading': 'Les 100 chaînes en cinq langues',
        'intro': 'La même carte que les fiches ci-dessus, mais dans les mots de cinq langues. Les flèches ne changent pas\u00a0: ↔ paire, ≠ contraire, ➔ suite. La colonne française vient en premier.',
        'headers': ['Français', 'Anglais', 'Russe', 'Italien', 'Grec'],
    },
    'en': {
        'heading': 'The 100 chains in five languages',
        'intro': 'The same map as the cards above, in the words of five languages. The arrows do not change: ↔ pair, ≠ opposite, ➔ sequence. English comes first.',
        'headers': ['English', 'French', 'Russian', 'Italian', 'Greek'],
    },
}

PATHS = {
    'ru': 'content/issues/2027-01/posts/top-100-a1-january-february-ru.json',
    'fr': 'content/issues/2027-01/posts/top-100-a1-january-february-fr.json',
    'en': 'content/issues/2027-01/posts/top-100-a1-january-february.json',
}


def blocks_for(lang):
    copy = COPY[lang]
    order = ORDER[lang]
    return [
        {'type': 'heading', 'level': 2, 'text': copy['heading']},
        {'type': 'paragraph', 'text': copy['intro']},
        {
            'type': 'table',
            'headers': copy['headers'],
            'rows': [[row[i] for i in order] for row in ROWS],
        },
    ]


REL_CLASS = {'↔': 'rel-pair', '≠': 'rel-opp', '➔': 'rel-seq'}
CARD_RE = re.compile(r'(<div class="chain-body">\s*)(.*?)(\s*</div>)', re.S)


def localize_cards(html, cells):
    """Rewrite the 100 chain cards in the edition's own words.

    The cards were authored in English and never localized, so the Russian and French
    editions printed "Hello ↔ Goodbye" under Russian heads. The five-language table
    already carries every chain in every edition language; this reads the same row.
    """
    if len(cells) != 100:
        raise SystemExit(f'expected 100 chains, got {len(cells)}')

    index = {'i': 0}

    def rebuild(match):
        body = match.group(2)
        cell = cells[index['i']]
        index['i'] += 1
        emojis = [e.group(1) if e else '' for e in
                  (re.match(r'\s*([^\w\s]+)', re.sub(r'<[^>]+>', '', span))
                   for span in re.findall(r'<span>(.*?)</span>', body))]
        parts = [part.strip() for part in re.split(r'\s*([↔≠➔])\s*', cell)]
        words = parts[0::2]
        arrows = parts[1::2]
        if len(words) != len(emojis):
            raise SystemExit(f'chain {index["i"]}: {len(words)} words but {len(emojis)} tiles in {cell!r}')
        out = []
        for i, word in enumerate(words):
            prefix = f'{emojis[i]} ' if emojis[i] else ''
            out.append(f'<span>{prefix}{word}</span>')
            if i < len(arrows):
                out.append(f'<span class="chain-rel {REL_CLASS[arrows[i]]}">{arrows[i]}</span>')
        return match.group(1) + ' '.join(out) + match.group(3)

    result = CARD_RE.sub(rebuild, html)
    if index['i'] != 100:
        raise SystemExit(f'rewrote {index["i"]} cards, expected 100')
    return result


def main():
    assert len(ROWS) == 100, len(ROWS)
    for lang, path in PATHS.items():
        data = json.loads(Path(path).read_text(encoding='utf-8'))
        heading = COPY[lang]['heading']
        data['blocks'] = [b for b in data['blocks'] if not (b.get('type') == 'heading' and b.get('text') == heading)]
        data['blocks'] = [b for b in data['blocks'] if b.get('type') != 'table' or b.get('headers') != COPY[lang]['headers']]
        data['blocks'] = [b for b in data['blocks'] if b.get('type') != 'paragraph' or b.get('text') != COPY[lang]['intro']]
        column = ROW_INDEX[lang]
        for block in data['blocks']:
            if isinstance(block.get('text'), str) and 'chain-body' in block['text']:
                block['text'] = localize_cards(block['text'], [row[column] for row in ROWS])
        data['blocks'].extend(blocks_for(lang))
        Path(path).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'{lang}: {len(data["blocks"])} blocks')


if __name__ == '__main__':
    main()
