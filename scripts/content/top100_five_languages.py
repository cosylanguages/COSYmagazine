#!/usr/bin/env python3
"""Build the Top 100 chain cards with their four companion-language rows.

ROWS owns the chain wording, relation symbols (↔ pair, ≠ opposite, ➔ sequence) and
the five language columns. Each card is regenerated from one row, so the edition's
own chain and the four translations cannot drift apart.
"""
import json
import re
from html import escape as html_escape
from pathlib import Path

from localize_top100_chains import DEK as CHAIN_DEK, localize as localize_chain_frames

ROWS = [
    # en, fr, it, ru, el
    ('Hello ↔ Goodbye', 'Bonjour ↔ Au revoir', 'Ciao ↔ Arrivederci', 'Привет ↔ До свидания', 'Γεια ↔ Αντίο'),
    ('Please ↔ Thank you', 'S’il vous plaît ↔ Merci', 'Per favore ↔ Grazie', 'Пожалуйста ↔ Спасибо', 'Παρακαλώ ↔ Ευχαριστώ'),
    ('Yes ≠ No', 'Oui ≠ Non', 'Sì ≠ No', 'Да ≠ Нет', 'Ναι ≠ Όχι'),
    ('Question ➔ Answer ➔ Discussion ➔ Presentation ➔ Debate', 'Question ➔ Réponse ➔ Discussion ➔ Présentation ➔ Débat', 'Domanda ➔ Risposta ➔ Discussione ➔ Presentazione ➔ Dibattito', 'Вопрос ➔ Ответ ➔ Обсуждение ➔ Презентация ➔ Дебаты', 'Ερώτηση ➔ Απάντηση ➔ Συζήτηση ➔ Παρουσίαση ➔ Αντιπαράθεση'),
    ('Listen ↔ Speak', 'Écouter ↔ Parler', 'Ascoltare ↔ Parlare', 'Слушать ↔ Говорить', 'Ακούω ↔ Μιλώ'),
    ('Alphabet ➔ Word ➔ Sentence ➔ Paragraph ➔ Text', 'Alphabet ➔ Mot ➔ Phrase ➔ Paragraphe ➔ Texte', 'Alfabeto ➔ Parola ➔ Frase ➔ Paragrafo ➔ Testo', 'Алфавит ➔ Слово ➔ Предложение ➔ Абзац ➔ Текст', 'Αλφάβητο ➔ Λέξη ➔ Πρόταση ➔ Παράγραφος ➔ Κείμενο'),
    ('Call ➔ Talk ➔ Hang up', 'Appeler ➔ Parler ➔ Raccrocher', 'Chiamare ➔ Parlare ➔ Riagganciare', 'Звонить ➔ Говорить ➔ Положить трубку', 'Καλώ ➔ Μιλώ ➔ Κλείνω'),
    ('Open ➔ Type ➔ Send', 'Ouvrir ➔ Écrire ➔ Envoyer', 'Aprire ➔ Scrivere ➔ Inviare', 'Открыть ➔ Набрать ➔ Отправить', 'Ανοίγω ➔ Γράφω ➔ Στέλνω'),
    ('Turn on ≠ Turn off', 'Allumer ≠ Éteindre', 'Accendere ≠ Spegnere', 'Включить ≠ Выключить', 'Ανάβω ≠ Σβήνω'),
    ('Who ➔ What ➔ Where ➔ When ➔ Why', 'Qui ➔ Quoi ➔ Où ➔ Quand ➔ Pourquoi', 'Chi ➔ Cosa ➔ Dove ➔ Quando ➔ Perché', 'Кто ➔ Что ➔ Где ➔ Когда ➔ Почему', 'Ποιος ➔ Τι ➔ Πού ➔ Πότε ➔ Γιατί'),
    ('Me ➔ You ➔ Us', 'Moi ➔ Toi ➔ Nous', 'Io ➔ Tu ➔ Noi', 'Я ➔ Ты ➔ Мы', 'Εγώ ➔ Εσύ ➔ Εμείς'),
    ('Boy ➔ Young man ➔ Man ➔ Father ➔ Grandfather', 'Garçon ➔ Jeune homme ➔ Homme ➔ Père ➔ Grand-père', 'Ragazzo ➔ Giovane uomo ➔ Uomo ➔ Padre ➔ Nonno', 'Мальчик ➔ Юноша ➔ Мужчина ➔ Отец ➔ Дедушка', 'Αγόρι ➔ Νεαρός άντρας ➔ Άντρας ➔ Πατέρας ➔ Παππούς'),
    ('Girl ➔ Young woman ➔ Woman ➔ Mother ➔ Grandmother', 'Fille ➔ Jeune femme ➔ Femme ➔ Mère ➔ Grand-mère', 'Ragazza ➔ Giovane donna ➔ Donna ➔ Madre ➔ Nonna', 'Девочка ➔ Девушка ➔ Женщина ➔ Мать ➔ Бабушка', 'Κορίτσι ➔ Νεαρή γυναίκα ➔ Γυναίκα ➔ Μητέρα ➔ Γιαγιά'),
    ('Man ↔ Woman', 'Homme ↔ Femme', 'Uomo ↔ Donna', 'Мужчина ↔ Женщина', 'Άντρας ↔ Γυναίκα'),
    ('Baby ➔ Child ➔ Teenager ➔ Adult ➔ Senior', 'Bébé ➔ Enfant ➔ Adolescent ➔ Adulte ➔ Senior', 'Neonato ➔ Bambino ➔ Adolescente ➔ Adulto ➔ Anziano', 'Младенец ➔ Ребёнок ➔ Подросток ➔ Взрослый ➔ Пожилой', 'Μωρό ➔ Παιδί ➔ Έφηβος ➔ Ενήλικας ➔ Ηλικιωμένος'),
    ('Young ≠ Old', 'Jeune ≠ Vieux', 'Giovane ≠ Vecchio', 'Молодой ≠ Старый', 'Νέος ≠ Γέρος'),
    ('Husband ↔ Wife', 'Mari ↔ Femme', 'Marito ↔ Moglie', 'Муж ↔ Жена', 'Ο σύζυγος ↔ Η σύζυγος'),
    ('Brother ↔ Sister', 'Frère ↔ Sœur', 'Fratello ↔ Sorella', 'Брат ↔ Сестра', 'Αδερφός ↔ Αδερφή'),
    ('Grandparents ➔ Parents ➔ Children', 'Grands-parents ➔ Parents ➔ Enfants', 'Nonni ➔ Genitori ➔ Figli', 'Бабушка и дедушка ➔ Родители ➔ Дети', 'Παππούδες ➔ Γονείς ➔ Παιδιά'),
    ('Stranger ➔ Acquaintance ➔ Friend ➔ Best friend', 'Inconnu ➔ Connaissance ➔ Ami ➔ Meilleur ami', 'Sconosciuto ➔ Conoscente ➔ Amico ➔ Migliore amico', 'Незнакомец ➔ Знакомый ➔ Друг ➔ Лучший друг', 'Άγνωστος ➔ Γνωστός ➔ Φίλος ➔ Καλύτερος φίλος'),
    ('Before ➔ Now ➔ After', 'Avant ➔ Maintenant ➔ Après', 'Prima ➔ Adesso ➔ Dopo', 'До ➔ Сейчас ➔ После', 'Πριν ➔ Τώρα ➔ Μετά'),
    ('Sunrise ➔ Morning ➔ Noon ➔ Sunset ➔ Night', 'Lever du soleil ➔ Matin ➔ Midi ➔ Coucher du soleil ➔ Nuit', 'Alba ➔ Mattina ➔ Mezzogiorno ➔ Tramonto ➔ Notte', 'Рассвет ➔ Утро ➔ Полдень ➔ Закат ➔ Ночь', 'Ανατολή ➔ Πρωί ➔ Μεσημέρι ➔ Δύση ➔ Νύχτα'),
    ('Yesterday ➔ Today ➔ Tomorrow', 'Hier ➔ Aujourd’hui ➔ Demain', 'Ieri ➔ Oggi ➔ Domani', 'Вчера ➔ Сегодня ➔ Завтра', 'Χθες ➔ Σήμερα ➔ Αύριο'),
    ('Second ➔ Minute ➔ Hour ➔ Day ➔ Week', 'Seconde ➔ Minute ➔ Heure ➔ Jour ➔ Semaine', 'Secondo ➔ Minuto ➔ Ora ➔ Giorno ➔ Settimana', 'Секунда ➔ Минута ➔ Час ➔ День ➔ Неделя', 'Δευτερόλεπτο ➔ Λεπτό ➔ Ώρα ➔ Μέρα ➔ Εβδομάδα'),
    ('Day ➔ Week ➔ Month ➔ Year ➔ Decade', 'Jour ➔ Semaine ➔ Mois ➔ Année ➔ Décennie', 'Giorno ➔ Settimana ➔ Mese ➔ Anno ➔ Decennio', 'День ➔ Неделя ➔ Месяц ➔ Год ➔ Десятилетие', 'Μέρα ➔ Εβδομάδα ➔ Μήνας ➔ Χρόνος ➔ Δεκαετία'),
    ('Spring ➔ Summer ➔ Autumn ➔ Winter ➔ New Year', 'Printemps ➔ Été ➔ Automne ➔ Hiver ➔ Nouvel An', 'Primavera ➔ Estate ➔ Autunno ➔ Inverno ➔ Capodanno', 'Весна ➔ Лето ➔ Осень ➔ Зима ➔ Новый год', 'Άνοιξη ➔ Καλοκαίρι ➔ Φθινόπωρο ➔ Χειμώνας ➔ Νέο Έτος'),
    ('Past ➔ Present ➔ Future', 'Passé ➔ Présent ➔ Futur', 'Passato ➔ Presente ➔ Futuro', 'Прошлое ➔ Настоящее ➔ Будущее', 'Παρελθόν ➔ Παρόν ➔ Μέλλον'),
    ('First ➔ Next ➔ Last', 'Premier ➔ Ensuite ➔ Dernier', 'Primo ➔ Poi ➔ Ultimo', 'Первый ➔ Потом ➔ Последний', 'Πρώτος ➔ Έπειτα ➔ Τελευταίος'),
    ('Slow ➔ Normal ➔ Fast ➔ Quick ➔ Lightning-fast', 'Lent ➔ Normal ➔ Rapide ➔ Vif ➔ Ultra-rapide', 'Lento ➔ Normale ➔ Veloce ➔ Rapido ➔ Fulmineo', 'Медленно ➔ Обычно ➔ Быстро ➔ Скоро ➔ Молниеносно', 'Αργά ➔ Κανονικά ➔ Γρήγορα ➔ Πολύ γρήγορα ➔ Αστραπιαία'),
    ('Always ➔ Usually ➔ Often ➔ Sometimes ➔ Never', 'Toujours ➔ Habituellement ➔ Souvent ➔ Parfois ➔ Jamais', 'Sempre ➔ Di solito ➔ Spesso ➔ A volte ➔ Mai', 'Всегда ➔ Обычно ➔ Часто ➔ Иногда ➔ Никогда', 'Πάντα ➔ Συνήθως ➔ Συχνά ➔ Μερικές φορές ➔ Ποτέ'),
    ('Wake up ➔ Get up', 'Se réveiller ➔ Se lever', 'Svegliarsi ➔ Alzarsi', 'Проснуться ➔ Встать', 'Ξυπνώ ➔ Σηκώνομαι'),
    ('Wash ➔ Brush teeth', 'Se laver ➔ Se brosser les dents', 'Lavarsi ➔ Lavarsi i denti', 'Мыться ➔ Чистить зубы', 'Πλένομαι ➔ Βουρτσίζω τα δόντια'),
    ('Put on ≠ Take off', 'Mettre ≠ Enlever', 'Indossare ≠ Togliere', 'Надеть ≠ Снять', 'Φοράω ≠ Βγάζω'),
    ('Start work ➔ Break ➔ Finish work', 'Commencer ➔ Pause ➔ Finir', 'Iniziare ➔ Pausa ➔ Finire', 'Начать работу ➔ Перерыв ➔ Закончить', 'Ξεκινώ ➔ Διάλειμμα ➔ Τελειώνω'),
    ('Go home ➔ Relax', 'Rentrer ➔ Se détendre', 'Tornare a casa ➔ Rilassarsi', 'Пойти домой ➔ Отдохнуть', 'Πάω σπίτι ➔ Χαλαρώνω'),
    ('Sleep ≠ Wake up', 'Dormir ≠ Se réveiller', 'Dormire ≠ Svegliarsi', 'Спать ≠ Проснуться', 'Κοιμάμαι ≠ Ξυπνώ'),
    ('Start ≠ Stop', 'Commencer ≠ Arrêter', 'Iniziare ≠ Fermare', 'Начать ≠ Остановить', 'Ξεκινώ ≠ Σταματώ'),
    ('Open ≠ Close', 'Ouvrir ≠ Fermer', 'Aprire ≠ Chiudere', 'Открыть ≠ Закрыть', 'Ανοίγω ≠ Κλείνω'),
    ('Dirty ➔ Clean ➔ Beautiful ➔ Wonderful ➔ Perfect', 'Sale ➔ Propre ➔ Beau ➔ Merveilleux ➔ Parfait', 'Sporco ➔ Pulito ➔ Bello ➔ Meraviglioso ➔ Perfetto', 'Грязный ➔ Чистый ➔ Красивый ➔ Прекрасный ➔ Идеальный', 'Βρόμικος ➔ Καθαρός ➔ Όμορφος ➔ Υπέροχος ➔ Τέλειος'),
    ('Dry ➔ Cloudy ➔ Rainy ➔ Stormy ➔ Snowy', 'Sec ➔ Nuageux ➔ Pluvieux ➔ Orageux ➔ Neigeux', 'Secco ➔ Nuvoloso ➔ Piovoso ➔ Temporalesco ➔ Nevoso', 'Сухо ➔ Облачно ➔ Дождливо ➔ Бурно ➔ Снежно', 'Στεγνό ➔ Συννεφιασμένο ➔ Βροχερό ➔ Θυελλώδες ➔ Χιονισμένο'),
    ('House ↔ Apartment', 'Maison ↔ Appartement', 'Casa ↔ Appartamento', 'Дом ↔ Квартира', 'Σπίτι ↔ Διαμέρισμα'),
    ('House ➔ Street ➔ Neighbourhood ➔ City ➔ Country', 'Maison ➔ Rue ➔ Quartier ➔ Ville ➔ Pays', 'Casa ➔ Strada ➔ Quartiere ➔ Città ➔ Paese', 'Дом ➔ Улица ➔ Район ➔ Город ➔ Страна', 'Σπίτι ➔ Δρόμος ➔ Γειτονιά ➔ Πόλη ➔ Χώρα'),
    ('Kitchen ➔ Dining room', 'Cuisine ➔ Salle à manger', 'Cucina ➔ Sala da pranzo', 'Кухня ➔ Столовая', 'Κουζίνα ➔ Τραπεζαρία'),
    ('Inside ≠ Outside', 'Dedans ≠ Dehors', 'Dentro ≠ Fuori', 'Внутри ≠ Снаружи', 'Μέσα ≠ Έξω'),
    ('Table ↔ Chair', 'Table ↔ Chaise', 'Tavolo ↔ Sedia', 'Стол ↔ Стул', 'Τραπέζι ↔ Καρέκλα'),
    ('Bed ➔ Sleep', 'Lit ➔ Dormir', 'Letto ➔ Dormire', 'Кровать ➔ Спать', 'Κρεβάτι ➔ Κοιμάμαι'),
    ('Key ➔ Lock', 'Clé ➔ Serrure', 'Chiave ➔ Serratura', 'Ключ ➔ Замок', 'Κλειδί ➔ Κλειδαριά'),
    ('Window ↔ Door', 'Fenêtre ↔ Porte', 'Finestra ↔ Porta', 'Окно ↔ Дверь', 'Παράθυρο ↔ Πόρτα'),
    ('Floor ≠ Ceiling', 'Sol ≠ Plafond', 'Pavimento ≠ Soffitto', 'Пол ≠ Потолок', 'Πάτωμα ≠ Ταβάνι'),
    ('Dark ➔ Dim ➔ Bright ➔ Sunny ➔ Dazzling', 'Sombre ➔ Faible ➔ Lumineux ➔ Ensoleillé ➔ Éblouissant', 'Buio ➔ Fioco ➔ Luminoso ➔ Soleggiato ➔ Abbagliante', 'Темно ➔ Тускло ➔ Светло ➔ Солнечно ➔ Ослепительно', 'Σκοτεινό ➔ Αμυδρό ➔ Φωτεινό ➔ Ηλιόλουστο ➔ Εκτυφλωτικό'),
    ('Hungry ➔ Eat ➔ Full', 'Faim ➔ Manger ➔ Rassasié', 'Fame ➔ Mangiare ➔ Sazio', 'Голодный ➔ Есть ➔ Сытый', 'Πεινασμένος ➔ Τρώω ➔ Χορτάτος'),
    ('Breakfast ➔ Lunch ➔ Dinner ➔ Dessert', 'Petit-déjeuner ➔ Déjeuner ➔ Dîner ➔ Dessert', 'Colazione ➔ Pranzo ➔ Cena ➔ Dessert', 'Завтрак ➔ Обед ➔ Ужин ➔ Десерт', 'Πρωινό ➔ Μεσημεριανό ➔ Βραδινό ➔ Επιδόρπιο'),
    ('Recipe ➔ Ingredients ➔ Cooking ➔ Meal', 'Recette ➔ Ingrédients ➔ Cuisson ➔ Repas', 'Ricetta ➔ Ingredienti ➔ Cottura ➔ Pasto', 'Рецепт ➔ Ингредиенты ➔ Готовка ➔ Блюдо', 'Συνταγή ➔ Υλικά ➔ Μαγείρεμα ➔ Γεύμα'),
    ('Seed ➔ Plant ➔ Flower ➔ Fruit ➔ Meal', 'Graine ➔ Plante ➔ Fleur ➔ Fruit ➔ Repas', 'Seme ➔ Pianta ➔ Fiore ➔ Frutto ➔ Pasto', 'Семя ➔ Растение ➔ Цветок ➔ Фрукт ➔ Блюдо', 'Σπόρος ➔ Φυτό ➔ Λουλούδι ➔ Φρούτο ➔ Γεύμα'),
    ('Meat ↔ Fish', 'Viande ↔ Poisson', 'Carne ↔ Pesce', 'Мясо ↔ Рыба', 'Κρέας ↔ Ψάρι'),
    ('Freezing ➔ Cold ➔ Cool ➔ Warm ➔ Hot ➔ Boiling', 'Glacial ➔ Froid ➔ Frais ➔ Chaud ➔ Très chaud ➔ Bouillant', 'Gelido ➔ Freddo ➔ Fresco ➔ Caldo ➔ Molto caldo ➔ Bollente', 'Ледяной ➔ Холодный ➔ Прохладный ➔ Тёплый ➔ Горячий ➔ Кипящий', 'Παγωμένο ➔ Κρύο ➔ Δροσερό ➔ Ζεστό ➔ Πολύ ζεστό ➔ Καυτό'),
    ('Salt ↔ Sugar', 'Sel ↔ Sucre', 'Sale ↔ Zucchero', 'Соль ↔ Сахар', 'Αλάτι ↔ Ζάχαρη'),
    ('Sweet ≠ Sour', 'Sucré ≠ Acide', 'Dolce ≠ Acido', 'Сладкий ≠ Кислый', 'Γλυκό ≠ Ξινό'),
    ('Coffee ↔ Tea', 'Café ↔ Thé', 'Caffè ↔ Tè', 'Кофе ↔ Чай', 'Καφές ↔ Τσάι'),
    ('Wine ↔ Beer', 'Vin ↔ Bière', 'Vino ↔ Birra', 'Вино ↔ Пиво', 'Κρασί ↔ Μπίρα'),
    ('Need ➔ Choose ➔ Buy', 'Besoin ➔ Choisir ➔ Acheter', 'Bisogno ➔ Scegliere ➔ Comprare', 'Нужно ➔ Выбрать ➔ Купить', 'Χρειάζομαι ➔ Διαλέγω ➔ Αγοράζω'),
    ('Supermarket ➔ Market', 'Supermarché ➔ Marché', 'Supermercato ➔ Mercato', 'Супермаркет ➔ Рынок', 'Σούπερ μάρκετ ➔ Αγορά'),
    ('Open ≠ Closed', 'Ouvert ≠ Fermé', 'Aperto ≠ Chiuso', 'Открыто ≠ Закрыто', 'Ανοιχτό ≠ Κλειστό'),
    ('Customer ↔ Cashier', 'Client ↔ Caissier', 'Cliente ↔ Cassiere', 'Покупатель ↔ Продавец', 'Πελάτης ↔ Ταμίας'),
    ('Price ↔ Discount', 'Prix ↔ Remise', 'Prezzo ↔ Sconto', 'Цена ↔ Скидка', 'Τιμή ↔ Έκπτωση'),
    ('Cheap ➔ Affordable ➔ Expensive ➔ Luxurious ➔ Priceless', 'Bon marché ➔ Abordable ➔ Cher ➔ Luxueux ➔ Inestimable', 'Economico ➔ Accessibile ➔ Caro ➔ Lussuoso ➔ Inestimabile', 'Дёшево ➔ Доступно ➔ Дорого ➔ Роскошно ➔ Бесценно', 'Φθηνό ➔ Προσιτό ➔ Ακριβό ➔ Πολυτελές ➔ Ανεκτίμητο'),
    ('Tiny ➔ Small ➔ Medium ➔ Large ➔ Huge', 'Minuscule ➔ Petit ➔ Moyen ➔ Grand ➔ Énorme', 'Minuscolo ➔ Piccolo ➔ Medio ➔ Grande ➔ Enorme', 'Крошечный ➔ Маленький ➔ Средний ➔ Большой ➔ Огромный', 'Μικροσκοπικό ➔ Μικρό ➔ Μεσαίο ➔ Μεγάλο ➔ Τεράστιο'),
    ('Card ↔ Cash', 'Carte ↔ Espèces', 'Carta ↔ Contanti', 'Карта ↔ Наличные', 'Κάρτα ↔ Μετρητά'),
    ('Buy ➔ Pay ➔ Take home', 'Acheter ➔ Payer ➔ Emporter', 'Comprare ➔ Pagare ➔ Portare a casa', 'Купить ➔ Оплатить ➔ Забрать', 'Αγοράζω ➔ Πληρώνω ➔ Παίρνω'),
    ('Earn ➔ Save ➔ Spend', 'Gagner ➔ Économiser ➔ Dépenser', 'Guadagnare ➔ Risparmiare ➔ Spendere', 'Заработать ➔ Накопить ➔ Потратить', 'Κερδίζω ➔ Αποταμιεύω ➔ Ξοδεύω'),
    ('Here ≠ There', 'Ici ≠ Là', 'Qui ≠ Là', 'Здесь ≠ Там', 'Εδώ ≠ Εκεί'),
    ('Near ≠ Far', 'Près ≠ Loin', 'Vicino ≠ Lontano', 'Близко ≠ Далеко', 'Κοντά ≠ Μακριά'),
    ('North ➔ East ➔ South ➔ West ➔ Centre', 'Nord ➔ Est ➔ Sud ➔ Ouest ➔ Centre', 'Nord ➔ Est ➔ Sud ➔ Ovest ➔ Centro', 'Север ➔ Восток ➔ Юг ➔ Запад ➔ Центр', 'Βορράς ➔ Ανατολή ➔ Νότος ➔ Δύση ➔ Κέντρο'),
    ('Map ➔ Location', 'Carte ➔ Lieu', 'Mappa ➔ Luogo', 'Карта ➔ Место', 'Χάρτης ➔ Τοποθεσία'),
    ('Bus ➔ Train ➔ Plane', 'Bus ➔ Train ➔ Avion', 'Autobus ➔ Treno ➔ Aereo', 'Автобус ➔ Поезд ➔ Самолёт', 'Λεωφορείο ➔ Τρένο ➔ Αεροπλάνο'),
    ('Station ➔ Platform', 'Gare ➔ Quai', 'Stazione ➔ Binario', 'Станция ➔ Платформа', 'Σταθμός ➔ Αποβάθρα'),
    ('Ticket ➔ Journey', 'Billet ➔ Voyage', 'Biglietto ➔ Viaggio', 'Билет ➔ Поездка', 'Εισιτήριο ➔ Ταξίδι'),
    ('Arrive ≠ Leave', 'Arriver ≠ Partir', 'Arrivare ≠ Partire', 'Приехать ≠ Уехать', 'Φτάνω ≠ Φεύγω'),
    ('Village ➔ Town ➔ City ➔ Capital ➔ Country ➔ Continent ➔ Planet', 'Village ➔ Bourg ➔ Ville ➔ Capitale ➔ Pays ➔ Continent ➔ Planète', 'Villaggio ➔ Cittadina ➔ Città ➔ Capitale ➔ Paese ➔ Continente ➔ Pianeta', 'Деревня ➔ Посёлок ➔ Город ➔ Столица ➔ Страна ➔ Континент ➔ Планета', 'Χωριό ➔ Κωμόπολη ➔ Πόλη ➔ Πρωτεύουσα ➔ Χώρα ➔ Ήπειρος ➔ Πλανήτης'),
    ('Hotel ↔ Hostel', 'Hôtel ↔ Auberge', 'Hotel ↔ Ostello', 'Отель ↔ Хостел', 'Ξενοδοχείο ↔ Χόστελ'),
    ('Face ➔ Eyes ➔ Nose ➔ Mouth', 'Visage ➔ Yeux ➔ Nez ➔ Bouche', 'Viso ➔ Occhi ➔ Naso ➔ Bocca', 'Лицо ➔ Глаза ➔ Нос ➔ Рот', 'Πρόσωπο ➔ Μάτια ➔ Μύτη ➔ Στόμα'),
    ('Finger ➔ Hand ➔ Arm ➔ Shoulder ➔ Body', 'Doigt ➔ Main ➔ Bras ➔ Épaule ➔ Corps', 'Dito ➔ Mano ➔ Braccio ➔ Spalla ➔ Corpo', 'Палец ➔ Кисть ➔ Рука ➔ Плечо ➔ Тело', 'Δάχτυλο ➔ Χέρι ➔ Μπράτσο ➔ Ώμος ➔ Σώμα'),
    ('Foot ➔ Toes', 'Pied ➔ Orteils', 'Piede ➔ Dita dei piedi', 'Нога ➔ Пальцы ног', 'Πόδι ➔ Δάχτυλα ποδιών'),
    ('Arm ↔ Leg', 'Bras ↔ Jambe', 'Braccio ↔ Gamba', 'Рука ↔ Нога', 'Χέρι ↔ Πόδι'),
    ('Healthy ≠ Sick', 'Sain ≠ Malade', 'Sano ≠ Malato', 'Здоровый ≠ Больной', 'Υγιής ≠ Άρρωστος'),
    ('Pain ➔ Medicine', 'Douleur ➔ Médicament', 'Dolore ➔ Medicina', 'Боль ➔ Лекарство', 'Πόνος ➔ Φάρμακο'),
    ('Fever ➔ Rest ➔ Recover', 'Fièvre ➔ Repos ➔ Guérir', 'Febbre ➔ Riposo ➔ Guarire', 'Жар ➔ Отдых ➔ Выздороветь', 'Πυρετός ➔ Ξεκούραση ➔ Γιατρεύομαι'),
    ('Doctor ➔ Hospital ➔ Pharmacy', 'Médecin ➔ Hôpital ➔ Pharmacie', 'Medico ➔ Ospedale ➔ Farmacia', 'Врач ➔ Больница ➔ Аптека', 'Γιατρός ➔ Νοσοκομείο ➔ Φαρμακείο'),
    ('Sick ➔ Doctor ➔ Medicine', 'Malade ➔ Médecin ➔ Médicament', 'Malato ➔ Medico ➔ Medicina', 'Больной ➔ Врач ➔ Лекарство', 'Άρρωστος ➔ Γιατρός ➔ Φάρμακο'),
    ('Wash hands ➔ Dry hands', 'Se laver les mains ➔ S’essuyer les mains', 'Lavarsi le mani ➔ Asciugarsi le mani', 'Мыть руки ➔ Вытирать руки', 'Πλένω τα χέρια ➔ Σκουπίζω τα χέρια'),
    ('Sad ➔ Unhappy ➔ Calm ➔ Happy ➔ Excited', 'Triste ➔ Malheureux ➔ Calme ➔ Heureux ➔ Excité', 'Triste ➔ Infelice ➔ Calmo ➔ Felice ➔ Eccitato', 'Грустный ➔ Несчастный ➔ Спокойный ➔ Счастливый ➔ Взволнованный', 'Λυπημένος ➔ Δυστυχισμένος ➔ Ήρεμος ➔ Χαρούμενος ➔ Ενθουσιασμένος'),
    ('Angry ➔ Annoyed ➔ Calm ➔ Cheerful ➔ Delighted', 'En colère ➔ Agacé ➔ Calme ➔ Joyeux ➔ Ravi', 'Arrabbiato ➔ Infastidito ➔ Calmo ➔ Allegro ➔ Deliziato', 'Злой ➔ Раздражённый ➔ Спокойный ➔ Весёлый ➔ Восхищённый', 'Θυμωμένος ➔ Ενοχλημένος ➔ Ήρεμος ➔ Κεφάτος ➔ Κατενθουσιασμένος'),
    ('Bored ➔ Interested ➔ Curious ➔ Fascinated ➔ Amazed', 'Ennuyé ➔ Intéressé ➔ Curieux ➔ Fasciné ➔ Émerveillé', 'Annoiato ➔ Interessato ➔ Curioso ➔ Affascinato ➔ Meravigliato', 'Скучающий ➔ Заинтересованный ➔ Любопытный ➔ Очарованный ➔ Изумлённый', 'Βαριεστημένος ➔ Ενδιαφερόμενος ➔ Περίεργος ➔ Γοητευμένος ➔ Έκπληκτος'),
    ('Terrible ➔ Bad ➔ Okay ➔ Good ➔ Excellent', 'Terrible ➔ Mauvais ➔ Moyen ➔ Bon ➔ Excellent', 'Terribile ➔ Cattivo ➔ Medio ➔ Buono ➔ Eccellente', 'Ужасно ➔ Плохо ➔ Нормально ➔ Хорошо ➔ Отлично', 'Απαίσιο ➔ Κακό ➔ Μέτριο ➔ Καλό ➔ Εξαιρετικό'),
    ('Impossible ➔ Difficult ➔ Possible ➔ Easy ➔ Effortless', 'Impossible ➔ Difficile ➔ Possible ➔ Facile ➔ Sans effort', 'Impossibile ➔ Difficile ➔ Possibile ➔ Facile ➔ Senza sforzo', 'Невозможно ➔ Трудно ➔ Возможно ➔ Легко ➔ Без усилий', 'Αδύνατο ➔ Δύσκολο ➔ Δυνατό ➔ Εύκολο ➔ Χωρίς κόπο'),
    ('Little ➔ Normal ➔ Big ➔ Massive ➔ Gigantic', 'Petit ➔ Normal ➔ Grand ➔ Massif ➔ Gigantesque', 'Piccolo ➔ Normale ➔ Grande ➔ Massiccio ➔ Gigantesco', 'Маленький ➔ Обычный ➔ Большой ➔ Массивный ➔ Гигантский', 'Μικρό ➔ Κανονικό ➔ Μεγάλο ➔ Ογκώδες ➔ Γιγάντιο'),
    ('Short ➔ Average ➔ Tall ➔ Very tall ➔ Gigantic', 'Petit ➔ Moyen ➔ Grand ➔ Très grand ➔ Gigantesque', 'Basso ➔ Medio ➔ Alto ➔ Molto alto ➔ Gigantesco', 'Низкий ➔ Средний ➔ Высокий ➔ Очень высокий ➔ Гигантский', 'Κοντός ➔ Μέτριος ➔ Ψηλός ➔ Πολύ ψηλός ➔ Γιγάντιος'),
    ('Few ➔ Some ➔ Much/Many ➔ A lot of ➔ Countless', 'Peu ➔ Quelques-uns ➔ Beaucoup ➔ Énormément ➔ D’innombrables', 'Pochi ➔ Alcuni ➔ Molti ➔ Moltissimo ➔ Innumerevoli', 'Мало ➔ Немного ➔ Много ➔ Очень много ➔ Бесчисленно', 'Λίγα ➔ Μερικά ➔ Πολλά ➔ Πάρα πολλά ➔ Αμέτρητα'),
    ('Impossible ➔ Unlikely ➔ Possible ➔ Likely ➔ Certain', 'Impossible ➔ Peu probable ➔ Possible ➔ Probable ➔ Certain', 'Impossibile ➔ Improbabile ➔ Possibile ➔ Probabile ➔ Certo', 'Невозможно ➔ Маловероятно ➔ Возможно ➔ Вероятно ➔ Точно', 'Αδύνατο ➔ Απίθανο ➔ Δυνατό ➔ Πιθανό ➔ Βέβαιο'),
    ('100 words ➔ A1 mastery', '100 mots ➔ niveau A1', '100 parole ➔ livello A1', '100 слов ➔ уровень A1', '100 λέξεις ➔ επίπεδο A1'),
]

ROW_INDEX = {'en': 0, 'fr': 1, 'it': 2, 'ru': 3, 'el': 4}
LANG_ORDER = {
    'ru': ('EN', 'FR', 'IT', 'EL'),
    'fr': ('EN', 'RU', 'IT', 'EL'),
    'en': ('FR', 'RU', 'IT', 'EL'),
}
LANG_LABELS = {
    'ru': {'EN': 'Англ.', 'FR': 'Франц.', 'IT': 'Итал.', 'EL': 'Греч.'},
    'fr': {'EN': 'Anglais', 'RU': 'Russe', 'IT': 'Italien', 'EL': 'Grec'},
    'en': {'FR': 'French', 'RU': 'Russian', 'IT': 'Italian', 'EL': 'Greek'},
}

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


REL_CLASS = {'↔': 'rel-pair', '≠': 'rel-opp', '➔': 'rel-seq'}
CARD_START_RE = re.compile(r'<div class="chain-card">')

CARD_PREFIX = {'en': 'Chain', 'fr': 'Chaîne', 'ru': 'Цепочка'}
CARD_TITLES = {
    'en': {
        5: 'From Alphabet to Text', 24: 'Calendar Units', 25: 'Seasons & New Year', 26: 'Time Horizons', 38: 'Quality Scale',
        39: 'Weather States', 41: 'From Home to Country', 53: 'From Seed to Meal',
        55: 'Temperature Scale', 72: 'Compass Points', 78: 'Settlement Scale', 81: 'From Finger to Body', 91: 'Emotional Intensity', 92: 'Interest & Curiosity',
        94: 'Task Complexity', 97: 'Quantity Scale', 98: 'Probability Scale',
    },
    'fr': {
        5: 'De l’alphabet au texte', 24: 'Unités du calendrier', 25: 'Saisons et Nouvel An', 26: 'Horizons temporels', 38: 'Échelle de qualité',
        39: 'États du temps', 41: 'De la maison au pays', 53: 'De la graine au repas',
        55: 'Échelle de température', 72: 'Points cardinaux', 78: 'Du village à la planète', 81: 'Du doigt au corps', 91: 'Intensité émotionnelle', 92: 'Intérêt et curiosité',
        94: 'Échelle de difficulté', 97: 'Échelle de quantité', 98: 'Échelle de probabilité',
    },
    'ru': {
        5: 'От алфавита к тексту', 24: 'Единицы календаря', 25: 'Сезоны и Новый год', 26: 'Временные горизонты', 38: 'Шкала качества',
        39: 'Погода', 41: 'От дома до страны', 53: 'От семени до блюда',
        55: 'Шкала температуры', 72: 'Стороны света', 78: 'От деревни к планете', 81: 'От пальца к телу', 91: 'Эмоциональная интенсивность', 92: 'Интерес и любопытство',
        94: 'Шкала сложности', 97: 'Шкала количества', 98: 'Шкала вероятности',
    },
}

CARD_EMOJIS = {
    3: '💬', 5: '🔤', 11: '👦', 12: '👧', 14: '👶', 19: '🤝', 21: '🌅',
    23: '⏱', 24: '📅', 25: '🌸', 28: '🐢', 29: '🔄', 38: '🧹', 39: '⛅',
    41: '🏠', 49: '🌗', 51: '🥣', 52: '🍳', 53: '🌱', 55: '❄️', 65: '💸',
    66: '🤏', 72: '🧭', 78: '🏘', 81: '🖐', 90: '😢', 91: '😠', 92: '🤔',
    93: '😞', 94: '🚫', 95: '🐭', 96: '📏', 97: '🔢', 98: '🎲',
}


TRANSLATIONS_OPEN = '<!-- chain-translations -->'
TRANSLATIONS_CLOSE = '<!-- /chain-translations -->'
TRANSLATIONS_RE = re.compile(
    r'\s*' + re.escape(TRANSLATIONS_OPEN) + r'.*?' + re.escape(TRANSLATIONS_CLOSE) + r'\s*',
    re.S,
)


def chain_cells_html(cell):
    words, arrows = parse_chain(cell)
    out = []
    for i, word in enumerate(words):
        out.append(f'<span class="wc-word">{html_escape(word)}</span>')
        if i < len(arrows):
            out.append(f'<span class="wc-arrow" aria-hidden="true">{html_escape(arrows[i])}</span>')
    return ''.join(out)


def translations_html(lang, row):
    rows = []
    for code in LANG_ORDER[lang]:
        label = LANG_LABELS[lang][code]
        cell = row[ROW_INDEX[code.lower()]]
        rows.append(f'''
    <div class="wc-row">
      <span class="wc-lang"><span class="wc-lang-full">{html_escape(label)}</span><span class="wc-lang-code" aria-hidden="true">{code}</span></span>
      <span class="wc-line">{chain_cells_html(cell)}</span>
    </div>''')
    return f'{TRANSLATIONS_OPEN}<div class="chain-translations">{"".join(rows)}\n  </div>{TRANSLATIONS_CLOSE}'


def strip_translations(body):
    body = re.sub(
        re.escape(TRANSLATIONS_OPEN) + r'.*?' + re.escape(TRANSLATIONS_CLOSE),
        '', body, flags=re.S,
    )
    body = re.sub(r'<div class="wc-row">.*?</div>', '', body, flags=re.S)
    return body.replace('<div class="chain-translations">', '').replace('</div>', '')


def div_end(html, open_start):
    depth = 0
    for match in re.finditer(r'<div\b[^>]*>|</div>', html[open_start:]):
        if match.group(0).startswith('</'):
            depth -= 1
        else:
            depth += 1
        if depth == 0:
            return open_start + match.end()
    raise SystemExit('unclosed chain-body div')


def localize_cards(html, cells, lang):
    """Rewrite the 100 chain cards and append the four companion-language rows.

    The cards were authored in English and never localized, so the Russian and French
    editions printed "Hello ↔ Goodbye" under Russian heads. The card owns the edition's
    own chain; the rows underneath carry the same chain in the other four languages.
    """
    if len(cells) != 100:
        raise SystemExit(f'expected 100 chains, got {len(cells)}')

    cards = list(CARD_START_RE.finditer(html))
    if len(cards) != 100:
        raise SystemExit(f'found {len(cards)} cards, expected 100')

    for index in range(len(cards) - 1, -1, -1):
        card_start = cards[index].start()
        card_end = div_end(html, card_start)
        body_match = re.compile(r'<div class="chain-body">\s*').search(html, card_start, card_end)
        if not body_match:
            raise SystemExit(f'card {index + 1} has no chain-body')
        body_end = div_end(html, body_match.start())
        body = strip_translations(html[body_match.end():body_end - len('</div>')])

        cell = cells[index]
        emojis = [e.group(1) if e else '' for e in
                  (re.match(r'\s*([^\w\s]+)', re.sub(r'<[^>]+>', '', span))
                   for span in re.findall(r'<span>(.*?)</span>', body))]
        parts = [part.strip() for part in re.split(r'\s*([↔≠➔])\s*', cell)]
        words = parts[0::2]
        arrows = parts[1::2]
        override = CARD_EMOJIS.get(index)
        if override:
            emojis = [override] + [''] * (len(words) - 1)
        elif len(words) != len(emojis):
            emojis = (emojis + [''] * len(words))[:len(words)]
        out = []
        for i, word in enumerate(words):
            prefix = f'{emojis[i]} ' if emojis[i] else ''
            out.append(f'<span>{prefix}{word}</span>')
            if i < len(arrows):
                out.append(f'<span class="chain-rel {REL_CLASS[arrows[i]]}">{arrows[i]}</span>')
        replacement = (
            html[card_start:body_match.start()]
            + '<div class="chain-body">\n                    '
            + ' '.join(out)
            + translations_html(lang, ROWS[index])
            + '\n                </div>\n            </div>'
        )
        html = html[:card_start] + replacement + html[card_end:]

    return html


def parse_chain(cell):
    parts = [part.strip() for part in re.split(r'\s*([↔≠➔])\s*', cell)]
    return parts[0::2], parts[1::2]


def retitle_cards(html, lang):
    prefix_word = CARD_PREFIX[lang]
    pattern = re.compile(rf'(<div class="chain-head">\s*<span>)(?:Chain|Chaîne|Цепочка) (\d+) · [^<]*(</span>)')

    def rebuild(match):
        number = int(match.group(2))
        title = CARD_TITLES[lang].get(number - 1)
        if not title:
            return match.group(0)
        return f'{match.group(1)}{prefix_word} {number} · {title}{match.group(3)}'

    return pattern.sub(rebuild, html)


def normalize_card_blocks(data):
    """Keep the intro paragraph separate from the chain list.

    The source used to put the intro, the legend and all 100 cards in one paragraph
    block. `renderBlockToHtml()` then wrapped that block in a `<p>`, which a browser
    repairs differently from the web page. Split it so the chain list starts with a
    block element and travels unchanged into print.
    """
    blocks = []
    for block in data['blocks']:
        text = block.get('text')
        if not isinstance(text, str) or 'chain-body' not in text:
            blocks.append(block)
            continue
        text = text.strip()
        if text.startswith('<div>'):
            text = text[len('<div>'):].strip()
            text = re.sub(r'(?:\s*</div>)+\s*$', '', text).rstrip()
        split_at = text.find('<p class="chain-legend">')
        if split_at > 0:
            intro_text = text[:split_at].strip()
            if intro_text:
                blocks.append(dict(block, text=intro_text))
            text = text[split_at:]
        text = f'<div>\n{text}\n</div>'
        blocks.append(dict(block, text=text))
    data['blocks'] = [b for b in blocks if str(b.get('text', '')).strip() not in ('', '<div>')]


def main():
    assert len(ROWS) == 100, len(ROWS)
    for lang, path in PATHS.items():
        data = json.loads(Path(path).read_text(encoding='utf-8'))
        heading = COPY[lang]['heading']
        data['blocks'] = [b for b in data['blocks'] if b.get('type') != 'word-chain']
        data['blocks'] = [b for b in data['blocks'] if not (b.get('type') == 'heading' and b.get('text') == heading)]
        data['blocks'] = [b for b in data['blocks'] if b.get('type') != 'table' or b.get('headers') != COPY[lang]['headers']]
        data['blocks'] = [b for b in data['blocks'] if b.get('type') != 'paragraph' or b.get('text') != COPY[lang]['intro']]
        normalize_card_blocks(data)
        column = ROW_INDEX[lang]
        if lang == 'en':
            data['dek'] = '100 progressive semantic chains across 10 ordered domains, with every chain carried in English, French, Russian, Italian and Greek.'
        for block in data['blocks']:
            if isinstance(block.get('text'), str) and 'chain-body' in block['text']:
                text = localize_cards(block['text'], [row[column] for row in ROWS], lang)
                if lang in ('ru', 'fr'):
                    text = localize_chain_frames(text, lang)
                    data['dek'] = CHAIN_DEK[lang]
                else:
                    text = retitle_cards(text, lang)
                block['text'] = text
        Path(path).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'{lang}: {len(data["blocks"])} blocks')


if __name__ == '__main__':
    main()
