#!/usr/bin/env python3
"""Localize the chain chrome of the Top 100 master list in the RU and FR editions.

The master list is authored as one raw-HTML block whose card headers, domain goals,
descriptions and milestone lines are English. The vocabulary pairs stay English on
purpose: the list is the cross-language backbone, and the edition's dek says the words
are the neutral reference. Everything that frames them is translated here.

Idempotent: the English strings are replaced, so a second run changes nothing.
"""
import json
import re
from pathlib import Path

NBSP = '\u00a0'

CHAIN_WORD = {'ru': 'Цепочка', 'fr': 'Chaîne'}
BADGE = {'ru': 'Уровень A1', 'fr': 'Niveau A1'}

CHAIN_TITLES = {
    'ru': [
        'Приветствия', 'Вежливость', 'Подтверждение', 'Вопрос и ответ',
        'Устная речь', 'Чтение и письмо', 'Телефонный звонок', 'Сообщение',
        'Включить и выключить', 'Вопросительные слова', 'Местоимения и группа',
        'Мужчина: возраст', 'Женщина: возраст', 'Мужчина и женщина', 'Взросление',
        'Возраст', 'Супруги', 'Брат и сестра', 'Семья', 'Друзья и знакомые',
        'Сегодня и рядом', 'Время суток', 'Вчера и завтра', 'Часы и минуты',
        'Будни и выходные', 'Времена года', 'Прошлое и будущее', 'Порядок действий',
        'Быстро и медленно', 'Как часто', 'Утро', 'Гигиена', 'Одеть и снять',
        'Рабочий день', 'Вечер', 'Сон и отдых', 'Начать и закончить',
        'Открыть и закрыть', 'Чисто и грязно', 'Сухо и мокро', 'Дом и квартира',
        'Вход и комнаты', 'Кухня и столовая', 'Где находится', 'Мебель',
        'Кровать и диван', 'Ключ и замок', 'Дверь и окно', 'Стены и потолок',
        'Свет и темнота', 'Голод и жажда', 'Завтрак, обед, ужин', 'Готовить и есть',
        'Овощи и фрукты', 'Мясо и рыба', 'Горячее и холодное', 'Соль и сахар',
        'Вкусы', 'Чай и кофе', 'Напитки', 'Купить и выбрать', 'Магазин и рынок',
        'Открыто и закрыто', 'Продавец и покупатель', 'Цена и скидка',
        'Дорого и дёшево', 'Размер упаковки', 'Карта и наличные', 'Оплатить и получить',
        'Заработать и потратить', 'Здесь и там', 'Близко и далеко',
        'Налево и направо', 'Найти дорогу', 'Автобус и поезд', 'Остановка и платформа',
        'Билет', 'Ехать и идти', 'Город и деревня', 'Отель и хостел', 'Лицо',
        'Руки', 'Ноги', 'Рука и нога', 'Здоровый и больной', 'Боль и лекарство',
        'Выздоровление', 'Больница и аптека', 'Врач и пациент', 'Мыть и чистить',
        'Радость и грусть', 'Спокойно и зло', 'Проснуться и уснуть',
        'Хорошо и плохо', 'Легко и трудно', 'Большой и маленький',
        'Низкий и высокий', 'Полный и пустой', 'Безопасно и опасно', 'Вершина A1',
    ],
    'fr': [
        'Salutations', 'Politesse', 'Confirmation', 'Question et réponse',
        'Communication orale', 'Lire et écrire', 'Appel téléphonique',
        'Message numérique', 'Allumer et éteindre', 'Mots interrogatifs',
        'Pronoms et groupe', 'Homme\u00a0: âge', 'Femme\u00a0: âge', 'Homme et femme',
        'Grandir', 'L’âge', 'Époux et épouse', 'Frère et sœur', 'La famille',
        'Amis et connaissances', 'Aujourd’hui et à proximité',
        'Moments de la journée', 'Hier et demain', 'Heures et minutes',
        'Semaine et week-end', 'Les quatre saisons', 'Passé et futur',
        'Ordre des actions', 'Vite et lentement', 'Fréquence', 'Le matin',
        'Hygiène', 'Mettre et enlever', 'Journée de travail', 'Le soir',
        'Sommeil et repos', 'Commencer et finir', 'Ouvrir et fermer',
        'Propre et sale', 'Sec et mouillé', 'Maison et appartement',
        'Entrée et pièces', 'Cuisine et salle à manger', 'Où se trouve',
        'Meubles', 'Lit et canapé', 'Clé et serrure', 'Porte et fenêtre',
        'Murs et plafond', 'Lumière et obscurité', 'Faim et soif',
        'Petit-déjeuner, déjeuner, dîner', 'Cuisiner et manger', 'Légumes et fruits',
        'Viande et poisson', 'Chaud et froid', 'Sel et sucre', 'Les saveurs',
        'Thé et café', 'Boissons', 'Acheter et choisir', 'Magasin et marché',
        'Ouvert et fermé', 'Vendeur et client', 'Prix et remise',
        'Cher et bon marché', 'Taille du paquet', 'Carte et espèces',
        'Payer et recevoir', 'Gagner et dépenser', 'Ici et là', 'Près et loin',
        'À gauche et à droite', 'Trouver son chemin', 'Bus et train',
        'Arrêt et quai', 'Le billet', 'Aller et venir', 'Ville et village',
        'Hôtel et auberge', 'Le visage', 'Les mains', 'Les jambes',
        'Main et jambe', 'Sain et malade', 'Douleur et remède', 'Guérison',
        'Hôpital et pharmacie', 'Médecin et patient', 'Laver et nettoyer',
        'Joie et tristesse', 'Calme et en colère', 'Se réveiller et s’endormir',
        'Bien et mal', 'Facile et difficile', 'Grand et petit', 'Bas et haut',
        'Plein et vide', 'Sûr et dangereux', 'Sommet A1',
    ],
}

DOMAIN_GOALS = {
    'ru': [
        'Домен 1: Первый контакт и базовый диалог',
        '👥 Домен 2: Я и связи с людьми',
        'Домен 3: Ориентация во времени',
        '🌅 Домен 4: Привычки и быт',
        'Домен 5: Дом и жильё',
        '🍽 Домен 6: Еда и вкус',
        '🛒 Домен 7: Покупки и оплата',
        '🗺 Домен 8: Передвижение по городу',
        '🩺 Домен 9: Здоровье и тело',
        'Домен 10: Описание и оттенки чувств',
    ],
    'fr': [
        'Domaine 1\u00a0: Premier contact et dialogue de base',
        '👥 Domaine 2\u00a0: Soi et liens sociaux',
        'Domaine 3\u00a0: Repères temporels et emploi du temps',
        '🌅 Domaine 4\u00a0: Habitudes et gestes du quotidien',
        'Domaine 5\u00a0: Logement et espaces',
        '🍽 Domaine 6\u00a0: Manger et parler du goût',
        '🛒 Domaine 7\u00a0: Achats et paiements',
        '🗺 Domaine 8\u00a0: Se déplacer en ville',
        '🩺 Domaine 9\u00a0: Santé et corps',
        'Domaine 10\u00a0: Description et nuances',
    ],
}

DOMAIN_NAMES = {
    'ru': [
        'Вежливость и общение', 'Люди, семья и кто я',
        'Время, календарь и порядок', 'День и повседневные действия',
        'Дом и пространство', 'Еда, напитки и стол', 'Покупки и деньги',
        'Дорога и город', 'Здоровье и тело',
        'Чувства, качества и противоположности',
    ],
    'fr': [
        'Politesse et communication', 'Les gens, la famille et l’identité',
        'Le temps, le calendrier et l’ordre', 'La journée et les gestes du quotidien',
        'La maison et les espaces', 'Manger, boire et la table',
        'Achats et argent', 'Voyage et ville', 'Santé et corps',
        'Sentiments, qualités et contraires',
    ],
}

DOMAIN_DESCS = {
    'ru': [
        'Начало для любого новичка. Открывает приветствия, вежливость, действия с телефоном и главные вопросительные слова первого дня.',
        'От приветствий к себе: представить себя, назвать свой возраст и описать родных.',
        'Ставит действие на шкалу времени: календарь, частота, порядок событий.',
        'Соединяет время и себя: привычки, рабочий график, простые бытовые действия.',
        'Ближайшее окружение: типы жилья, комнаты, мебель и граница «внутри — снаружи».',
        'Самое нужное за столом: заказать еду, сказать о голоде, назвать вкус и поужинать вне дома.',
        'Экономическая самостоятельность: спросить цену, выбрать товар, понять скидку и заплатить.',
        'Свобода движения за пределы дома и магазина: транспорт, дорога, билеты, ночлег.',
        'Страховка на всякий случай: части тела, симптомы, врач и лекарство.',
        'Завершающий домен: чувства, оценки, контрасты и полная свобода на уровне A1.',
    ],
    'fr': [
        'Le point de départ de tout débutant. Ouvre les salutations, la politesse, les gestes du téléphone et les mots interrogatifs du premier jour.',
        'Des salutations à soi\u00a0: se présenter, donner son âge et décrire sa famille.',
        'Ancre l’action dans le temps\u00a0: calendrier, fréquence, ordre des événements.',
        'Unit le temps et soi\u00a0: habitudes, horaires de travail, gestes simples du quotidien.',
        'L’environnement immédiat\u00a0: types de logement, pièces, meubles et la frontière dedans\u00a0/ dehors.',
        'L’essentiel à table\u00a0: commander, dire sa faim, nommer un goût et dîner dehors.',
        'L’autonomie économique\u00a0: demander un prix, choisir un produit, comprendre une remise et payer.',
        'La liberté de mouvement au-delà de la maison et du magasin\u00a0: transports, chemin, billets, hébergement.',
        'Le filet de sécurité\u00a0: parties du corps, symptômes, médecin et médicament.',
        'Le domaine final\u00a0: sentiments, évaluations, contrastes et l’aisance complète du niveau A1.',
    ],
}

MILESTONE_TITLES = {
    'ru': [f'Веха {n} · что я умею' for n in range(1, 11)],
    'fr': [f'Jalon {n} · ce que je sais faire' for n in range(1, 11)],
}

MILESTONE_BODIES = {
    'ru': [
        'Здоровается, задаёт простые вопросы со словами кто, что, где, вежливо просит и выдерживает первый контакт.',
        'Представляется сам и представляет других, называет возрастную группу и ближайших родственников.',
        'Говорит об относительном времени, называет дни и времена года, назначает встречу и выстраивает события по порядку.',
        'Описывает весь день от подъёма до сна и управляет простыми бытовыми действиями.',
        'Описывает жильё, называет комнаты и мебель, говорит, где находится вещь — в доме или на улице.',
        'Заказывает еду и напитки в кафе, говорит о своих предпочтениях за столом.',
        'Делает покупки сам, спрашивает цену, выбирает способ оплаты — картой или наличными — и рассчитывается.',
        'Ориентируется в городе, спрашивает и понимает дорогу, покупает билет и заселяется в гостиницу.',
        'Объясняет симптомы, показывает части тела, идёт в аптеку или к врачу и выполняет простые предписания.',
        'Держит в голове полную карту из 100 цепочек A1 в десяти доменах реальной жизни.',
    ],
    'fr': [
        'Sait saluer, poser les questions de base (qui, quoi, où), faire une demande polie et gérer un premier contact.',
        'Sait se présenter et présenter quelqu’un, donner sa tranche d’âge et nommer ses proches.',
        'Sait situer dans le temps, nommer les jours et les saisons, fixer un rendez-vous et ordonner les événements.',
        'Sait décrire une journée entière, du réveil au coucher, et maîtriser les gestes simples du quotidien.',
        'Sait décrire un logement, nommer les pièces et les meubles, dire si l’on est dedans ou dehors.',
        'Sait commander à manger et à boire, dire ses goûts et dîner dehors.',
        'Sait faire ses achats seul, demander un prix, choisir entre carte et espèces et payer.',
        'Sait se repérer en ville, demander et suivre un chemin, acheter un billet et prendre une chambre.',
        'Sait expliquer des symptômes, montrer une partie du corps, aller à la pharmacie ou chez le médecin et suivre les consignes.',
        'Possède la carte complète des 100 chaînes A1 réparties en dix domaines de la vie réelle.',
    ],
}

DEK = {
    'ru': 'Сто цепочек A1 в десяти доменах: подписи, цели и вехи по-русски, а в каждой карточке — та же цепочка на английском, французском, итальянском и греческом.',
    'fr': 'Cent chaînes A1 en dix domaines\u00a0: les titres, les objectifs et les jalons sont en français ; chaque carte porte aussi la chaîne en anglais, en russe, en italien et en grec.',
}


def localize(text, lang):
    for idx, title in enumerate(CHAIN_TITLES[lang], start=1):
        text = re.sub(
            rf'<span>Chain {idx} · [^<]*</span>',
            f'<span>{CHAIN_WORD[lang]} {idx} · {title}</span>',
            text,
        )
    text = text.replace('<span class="chain-badge">A1 Level</span>',
                        f'<span class="chain-badge">{BADGE[lang]}</span>')
    goals = re.findall(r'<div class="domain-goal">(.*?)</div>', text, flags=re.S)
    for old, new in zip(goals, DOMAIN_GOALS[lang]):
        text = text.replace(f'<div class="domain-goal">{old}</div>',
                            f'<div class="domain-goal">{new}</div>', 1)
    names = re.findall(r'<h2>(.*?)</h2>', text, flags=re.S)
    for old, new in zip(names, DOMAIN_NAMES[lang]):
        text = text.replace(f'<h2>{old}</h2>', f'<h2>{new}</h2>', 1)
    descs = re.findall(r'<p class="domain-desc">(.*?)</p>', text, flags=re.S)
    for old, new in zip(descs, DOMAIN_DESCS[lang]):
        text = text.replace(f'<p class="domain-desc">{old}</p>',
                            f'<p class="domain-desc">{new}</p>', 1)
    titles = re.findall(r'<div class="milestone-title">(.*?)</div>', text, flags=re.S)
    for old, new in zip(titles, MILESTONE_TITLES[lang]):
        text = text.replace(f'<div class="milestone-title">{old}</div>',
                            f'<div class="milestone-title">{new}</div>', 1)
    bodies = re.findall(r'(<div class="milestone-box">\s*<div class="milestone-title">.*?</div>\s*<p[^>]*>)(.*?)(</p>)',
                        text, flags=re.S)
    for (head, old, tail), new in zip(bodies, MILESTONE_BODIES[lang]):
        text = text.replace(f'{head}{old}{tail}', f'{head}{new}{tail}', 1)
    return text


def main():
    for lang in ('ru', 'fr'):
        path = Path(f'content/issues/2027-01/posts/top-100-a1-january-february-{lang}.json')
        data = json.loads(path.read_text(encoding='utf-8'))
        data['blocks'][1]['text'] = localize(data['blocks'][1]['text'], lang)
        data['dek'] = DEK[lang]
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'localized {path.name}')


if __name__ == '__main__':
    main()
