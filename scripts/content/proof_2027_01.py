#!/usr/bin/env python3
"""Issue 2027.01 proofreading pass.

One table of exact replacements, applied to the issue sources. Each entry asserts its
old string is present, so a change that no longer matches fails loudly instead of
silently doing nothing. Run after editing; it is idempotent (a second run finds the
new text and stops on the first assert).
"""
import sys
from pathlib import Path

ROOT = Path('content/issues/2027-01/posts')

FIXES = [
    # --- grammar and spelling -------------------------------------------------
    ('keeping-up-with-science-january-february-first-hundred-words-ru.json',
     'стоят больше следующих тысячи', 'стоят больше следующей тысячи'),
    ('debatable-relatable-january-february-school-or-you-ru.json',
     'от чего эта предпочтение', 'от чего это предпочтение'),
    ('in-conversation-founder-school-years-ru.json',
     'что он не способен к языкам', 'что она не способна к языкам'),
    ('if-you-were-january-february-teacher-of-frightened-adults-ru.json',
     'болтать между друг другом', 'болтать друг с другом'),
    ('the-issues-list-january-february.json',
     'музыка Анатолия Ленина', 'музыка Анатолия Лепина'),
    ('in-conversation-founder-january-february-ru.json',
     'и в этом сердце нашего номера', 'и в этом — сердце нашего номера'),
    ('in-conversation-founder-january-february-ru.json',
     'я понял: блогу нужна постоянная активность, туда нужно постоянно что-то выкладывать.',
     'я понял: во-первых, блогу нужна постоянная активность — туда нужно постоянно что-то выкладывать.'),
    ('in-conversation-founder-january-february-ru.json',
     'Чем же особенный этот первый номер?', 'Чем особенен этот первый номер?'),

    # --- verbs guide ----------------------------------------------------------
    ('top-10-verbs-ru-january-february.json',
     'соберите их в четыре группы', 'соберите их в пять групп'),
    ('top-10-verbs-ru-january-february.json',
     '«Разноспр.» — разноспрягаемый, звёздочка (*) — возвратный: σκέφτομαι, «думать о себе».',
     '«Разноспр.» — разноспрягаемый; «прав.» — правильный глагол; «модальный» — модальный (can, must); «особая» — особое спряжение; звёздочка (*) — глагол с пассивной формой и активным значением (деэпонентный): σκέφτομαι — «думаю».'),
    ('top-10-verbs-ru-january-february.json', 'τρώω — B', 'τρώω — неправ.'),
    ('top-10-verbs-ru-january-february.json',
     'Глагол учиться не может присоединять прямое дополнение без предлога. Если есть предмет изучения, говорим «изучать что?» или «учить что?».',
     'Глагол учиться не принимает прямого дополнения: нельзя «учусь русский язык». Если есть предмет изучения, говорим «учиться чему?» или «изучать что?»: «учусь русскому языку», «изучаю русский язык».'),

    # --- words desk -----------------------------------------------------------
    ('words-desk-january-february-words-you-want-to-say.json',
     'В разговорной речи допустимо «скучаю за тобой», но норма — «по».',
     '«Скучаю за тобой» — региональная, не литературная форма; норма — «по».'),
    ('words-desk-january-february-words-you-want-to-say.json',
     'В русском «люблю» — признание, а не оценка: сказанное не вовремя, оно меняет отношения, а не описывает их.',
     'О вещах «люблю» — спокойная оценка («люблю музыку»); о человеке — признание: сказанное не вовремя, оно меняет отношения, а не описывает их.'),
    ('words-desk-january-february-words-you-want-to-say.json',
     'Английское I like this song ставит в центр человека, и учащийся согласует глагол с собой: «нравятся».',
     'Английское I like this song ставит в центр человека, и учащийся согласует глагол с собой: «нравятся». Он слышит «мне нравятся песни» и переносит -ятся на всё подряд, хотя глагол согласуется с тем, что нравится: песня — нравится, песни — нравятся.'),

    # --- other articles -------------------------------------------------------
    ('grammar-made-cosy-january-february-the-word-you-walk-around.json',
     'Второе «я» заставляет добавить глагол', 'Вторая часть фразы заставляет добавить глагол'),
    ('the-greatest-quotes-january-february-on-beginning-ru.json',
     'коридор Смита выбран', 'коридор Смита задан'),
    ('test-yourself-january-february-take-away-ru.json',
     'Если бы я мог повторить один разговор из этого номера, я ____ разговор из «Дня сурка».',
     'Если бы я мог повторить один разговор из этого номера, я выбрал бы ____ (какой?).'),

    # --- master list ----------------------------------------------------------
    ('top-100-a1-january-february-ru.json', 'Проснулся ≠ Спящий', 'Бодрствующий ≠ Спящий'),
]

BATCH2 = [
    # --- opener: three questions vs two parts --------------------------------
    ('i-couldnt-help-but-wonder-january-february-who-decided.json',
     'У номера три вопроса, и они идут в том же порядке, что и две части журнала:',
     'У номера три вопроса: первый и второй относятся к части первой, третий — к части второй:'),

    # --- impostor: the two halves said the same thing, and "другие" appeared out of nowhere
    ('mind-matters-january-february-imposter-at-the-front-ru.json',
     'вы не притворяетесь квалифицированным — вы притворяетесь, что вы не новичок',
     'вы не боитесь оказаться неквалифицированным — вы притворяетесь, что вы не новичок'),
    ('mind-matters-january-february-imposter-at-the-front-ru.json',
     'Поэтому взрослые проводят первые уроки, скрывая, ради чего пришли',
     'Поэтому взрослые проводят первые уроки, скрывая, что они новички'),
    ('mind-matters-january-february-imposter-at-the-front-ru.json',
     'Вы начинаете то, что другие не могут начать. Вы продвигаетесь дальше и расширяете кругозор, пока другие сидят и ничего не делают, зато потом хвастаются: «Вот смотрите, какой у меня уровень языка» или «Смотрите, я могу говорить на этом языке без проблем».',
     'Начать — это работа, которую многие откладывают годами: они говорят о языке, покупают учебник и не открывают его. Вы открыли.'),
    ('mind-matters-january-february-imposter-at-the-front-ru.json',
     'и топ-100 слов, которые нужно знать',
     'и топ-100 A1: сто цепочек, около девятисот слов, которые нужно знать'),
    ('mind-matters-january-february-imposter-at-the-front-ru.json',
     'сто слов, которые несут большую часть всего, что вы будете читать, выстроены так, чтобы составить фразу уже в первый месяц',
     'сто цепочек выстроены так, чтобы составить фразу уже в первый месяц'),

    # --- comparative aspect: five languages, and the Russian row ------------
    ('grammar-made-cosy-january-february-comparative-aspect-ru.json',
     'Каждая языковая семья смотрит на «начало» через свою психологическую линзу.',
     'Каждый язык смотрит на «начало» через свою психологическую линзу.'),
    ('grammar-made-cosy-january-february-comparative-aspect-ru.json',
     '"заговорил"', '"я заговорил"'),
    ('grammar-made-cosy-january-february-comparative-aspect-ru.json',
     'Несёт тот же тёплый повествовательный пульс.',
     'Passato remoto — время рассказа: начало как точка в повествовании; passato prossimo (ho cominciato) звучит как факт из жизни, то есть как во французском.'),

    # --- school years: dek, the connecting line, and the rebel cause --------
    ('in-conversation-founder-school-years-ru.json',
     'об учителях, которые изменили температуру в комнате, и о годах вне языков до возвращения',
     'об учителе, который изменил температуру в комнате, и о годах, когда он перестал учить язык намеренно'),
    ('in-conversation-founder-school-years-ru.json',
     'Я был бунтарём, поэтому заставлял себя и старался избегать любых негативных моментов. Но учительница, которая действительно не помогла, — это моя учительница математики и геометрии.',
     'Я был бунтарём и не хотел показывать, что это меня задело. Учительница английского колебалась, но по-настоящему не помогла мне математичка.'),

    # --- first lesson: the phantom quote and the repeated answer ------------
    ('in-conversation-founder-first-lesson-ru.json',
     '**Алфинур М.:** Вы сказали, что первый урок — не грамматическая таблица. Как он выглядит минута за минутой?',
     '**Алфинур М.:** Первый урок — не грамматическая таблица. Как он выглядит минута за минутой?'),
    ('in-conversation-founder-first-lesson-ru.json',
     ' И три вещи. Первое: любите свою работу; если не любите — меняйте её. Второе: любите своих учеников; если не любите — отпустите их. Третье: говорите и будьте креативными. Учителям сегодня креативность нужна больше, чем когда-либо. Спасибо.',
     ' Спасибо.'),
    ('in-conversation-founder-first-lesson-ru.json',
     'и почему метод должен менять форму для шестнадцатилетнего подростка, уставшего родителя и семидесятилетнего человека',
     'и как метод меняется с возрастом — хотя смешанных групп, где сидят подросток, родитель и семидесятилетний, он не делает'),

    # --- if you were: the same promise about one mixed class ----------------
    ('if-you-were-january-february-teacher-of-frightened-adults-ru.json',
     'и почему один и тот же метод должен менять форму для шестнадцатилетнего',
     'и как один и тот же метод меняет форму для шестнадцатилетнего'),
]

BATCH3 = [
    # --- recipes: timings and steps that drifted between the two columns ----
    ('culinary-salon-january-february.json',
     'Смажьте желтком, нарисуйте остриём ножа узор и выпекайте 30–35 минут до золотистого цвета.',
     'Смажьте желтком, нарисуйте остриём ножа узор, сделайте в центре маленькое отверстие для пара и выпекайте 25–30 минут до золотистого цвета.'),
    ('culinary-salon-january-february.json',
     'уберите в холодильник на 20 минут', 'уберите в холодильник на час'),
    ('culinary-salon-january-february.json',
     'Остудите пирог и разрежьте его в полночь или за первой трапезой года.',
     'Остудите, посыпьте сахарной пудрой и нарежьте ломтиками: пирог режут в полночь или за первой трапезой года.'),
    ('culinary-salon-january-february.json',
     'Подавайте с ломтиками горячего котекино или просто с хорошим оливковым маслом.',
     'Подавайте с ломтиками горячего котекино, если вы его взяли.'),
    ('culinary-salon-january-february-en.json',
     'Brush with the egg yolk, draw a pattern with the tip of a knife and bake for 30 to 35 minutes, until golden.',
     'Brush with the egg yolk, draw a pattern with the tip of a knife, make a small steam hole in the centre and bake for 25 to 30 minutes, until golden.'),
    ('culinary-salon-january-february-en.json', 'chill for 20 minutes', 'chill for an hour'),
    ('culinary-salon-january-february-en.json',
     'Cool the cake and cut it at midnight, or at the first meal of the year.',
     'Cool the cake, dust it with icing sugar and cut it into slices at midnight, or at the first meal of the year.'),
    ('culinary-salon-january-february-fr.json',
     'Dorez au jaune d’œuf, dessinez un motif avec la pointe d’un couteau et faites cuire 30 à 35 minutes, jusqu’à ce que la galette soit dorée.',
     'Dorez au jaune d’œuf, dessinez un motif avec la pointe d’un couteau, faites une petite cheminée au centre et faites cuire 25 à 30 minutes, jusqu’à ce que la galette soit dorée.'),
    ('culinary-salon-january-february-fr.json', 'mettez au frais 20 minutes', 'mettez au frais une heure'),
    ('culinary-salon-january-february-fr.json',
     'Laissez refroidir et coupez le gâteau à minuit, ou au premier repas de l’année.',
     'Laissez refroidir, saupoudrez de sucre glace et coupez le gâteau en tranches à minuit, ou au premier repas de l’année.'),
]

BATCH4 = [
    # --- quiz: calques, the missing column, and one wrong agreement --------
    ('test-yourself-january-february-take-away-ru.json',
     '**Скажите:** Используйте настоящее простое время с наречием, чтобы описать одно дело, которое вы делаете каждый год.',
     '**Скажите:** Используйте настоящее время и слово «всегда», чтобы описать одно дело, которое вы делаете каждый год: «Мы всегда…».'),
    ('test-yourself-january-february-take-away-ru.json',
     'см. колонку Wonder', 'см. рубрику «И тут я задумался»'),
    ('test-yourself-january-february-take-away-ru.json',
     '3 ложь (она на шотландском)', '3 ложь (это шотландский язык)'),
    ('test-yourself-january-february-take-away.json',
     'Use the present simple with an adverb to describe one thing you do every year.',
     'Use the present tense and the word always to describe one thing you do every year: “We always…”.'),
    ('test-yourself-january-february-take-away.json',
     'see the Wonder column', 'see the I Couldn’t Help But Wonder column'),
    ('test-yourself-january-february-take-away-fr.json',
     'voir la chronique Wonder', 'voir la chronique « Et là je m’intéresse »'),
    ('test-yourself-january-february-take-away-fr.json',
     'Utilisez le présent simple avec un adverbe pour décrire une chose que vous faites chaque année.',
     'Utilisez le présent et le mot toujours pour décrire une chose que vous faites chaque année\u00a0: « Nous toujours… ».'),

    # --- crossword: two clues that asked the wrong question ----------------
    ('crossword-january-february-start-over.json',
     'С чем взрослый ученик возвращается к заброшенному языку',
     'Что происходит, когда взрослый снова берётся за заброшенный язык'),
    ('crossword-january-february-start-over.json',
     'Половина любого разговора, и та, которую школа пропускает',
     'Что делать: половина любого разговора, которую школа пропускает'),
    ('crossword-january-february-start-over.json',
     'после которого вы почувствовали стыд или тревогу и стали избегать языка',
     'после которого вы почувствовали унижение, тревогу или уверенность, что не получается, и стали избегать языка'),
]

BATCH5 = [
    # --- promises the pages did not keep -----------------------------------
    ('keeping-up-with-science-january-february-first-hundred-words-ru.json',
     'Дальше — стол: сначала десять глаголов, потом сто слов, которые они держат вместе.',
     'Дальше — стол: сначала десять глаголов, потом сто цепочек — около девятисот слов, — которые они держат вместе.'),
    ('the-greatest-quotes-january-february-on-beginning-ru.json',
     'Дальше — список месяца, рецепты и кроссворд: части журнала, которые используют, а не читают.',
     'Дальше — рецепты, кроссворд и проверка: части журнала, которые используют, а не читают.'),
    ('words-desk-january-february-words-you-want-to-say.json',
     'Слова о любви, три способа сказать их вслух и ошибка, которую делает почти каждый.',
     'Слова о любви, три способа сказать их вслух и три ошибки, которые делает почти каждый.'),
    ('grammar-made-cosy-january-february-the-word-you-walk-around.json',
     'Не совсем так: три слова, которые вы обходите',
     'Не совсем так: три конструкции, которые вы обходите'),
    ('top-10-verbs-ru-january-february.json',
     'После десяти глаголов: три механизма, чтобы сказать всё',
     'После десяти глаголов: три механизма и несколько ловушек'),
    ('idiom-detective-january-february-beginning-again-ru.json',
     'Пять языков, пять способов сказать «снова с начала» — и одна деталь, которую каждый скрывает.',
     'Пять языков, пять способов сказать «снова с начала» — и одна деталь, которая есть во всех пяти: начать заново можно только вслух.'),

    # --- the master list's own promise: chains, not a word count -----------
    ('top-100-a1-january-february-ru.json', '100 слов ➔ уровень A1', '100 цепочек ➔ уровень A1'),
    ('top-100-a1-january-february-ru.json', '100 words ➔ A1 mastery', '100 chains ➔ A1'),
    ('top-100-a1-january-february-ru.json', '100 mots ➔ niveau A1', '100 chaînes ➔ niveau A1'),
    ('top-100-a1-january-february-ru.json', '100 parole ➔ livello A1', '100 catene ➔ livello A1'),
    ('top-100-a1-january-february-ru.json', '100 λέξεις ➔ επίπεδο A1', '100 αλυσίδες ➔ επίπεδο A1'),
    ('top-100-a1-january-february-fr.json', '100 mots ➔ niveau A1', '100 chaînes ➔ niveau A1'),
    ('top-100-a1-january-february-fr.json', '100 words ➔ A1 mastery', '100 chains ➔ A1'),
    ('top-100-a1-january-february-fr.json', '100 слов ➔ уровень A1', '100 цепочек ➔ уровень A1'),
    ('top-100-a1-january-february-fr.json', '100 parole ➔ livello A1', '100 catene ➔ livello A1'),
    ('top-100-a1-january-february-fr.json', '100 λέξεις ➔ επίπεδο A1', '100 αλυσίδες ➔ επίπεδο A1'),
    ('top-100-a1-january-february.json', '100 words ➔ A1 mastery', '100 chains ➔ A1'),
    ('top-100-a1-january-february.json', '100 mots ➔ niveau A1', '100 chaînes ➔ niveau A1'),
    ('top-100-a1-january-february.json', '100 слов ➔ уровень A1', '100 цепочек ➔ уровень A1'),
    ('top-100-a1-january-february.json', '100 parole ➔ livello A1', '100 catene ➔ livello A1'),
    ('top-100-a1-january-february.json', '100 λέξεις ➔ επίδο A1', '100 αλυσίδες ➔ επίπεδο A1'),

    # --- chain 64: seller, not cashier -------------------------------------
    ('top-100-a1-january-february-ru.json', 'Customer ↔ Cashier', 'Customer ↔ Seller'),
    ('top-100-a1-january-february-ru.json', 'Client ↔ Caissier', 'Client ↔ Vendeur'),
    ('top-100-a1-january-february-ru.json', 'Cliente ↔ Cassiere', 'Cliente ↔ Venditore'),
    ('top-100-a1-january-february-ru.json', 'Πελάτης ↔ Ταμίας', 'Πελάτης ↔ Πωλητής'),
    ('top-100-a1-january-february-ru.json', 'Цепочка 64 · Продавец и покупатель', 'Цепочка 64 · Покупатель и продавец'),
    ('top-100-a1-january-february-fr.json', 'Customer ↔ Cashier', 'Customer ↔ Seller'),
    ('top-100-a1-january-february-fr.json', 'Client ↔ Caissier', 'Client ↔ Vendeur'),
    ('top-100-a1-january-february-fr.json', 'Cliente ↔ Cassiere', 'Cliente ↔ Venditore'),
    ('top-100-a1-january-february-fr.json', 'Πελάτης ↔ Ταμίας', 'Πελάτης ↔ Πωλητής'),
    ('top-100-a1-january-february-fr.json', 'Chaîne 64 · Vendeur et client', 'Chaîne 64 · Client et vendeur'),
    ('top-100-a1-january-february.json', 'Customer ↔ Cashier', 'Customer ↔ Seller'),
    ('top-100-a1-january-february.json', 'Client ↔ Caissier', 'Client ↔ Vendeur'),
    ('top-100-a1-january-february.json', 'Cliente ↔ Cassiere', 'Cliente ↔ Venditore'),
    ('top-100-a1-january-february.json', 'Πελάτης ↔ Ταμίας', 'Πελάτης ↔ Πωλητής'),
]

BATCH6 = [
    # --- Latin words inside Russian copy -----------------------------------
    ('top-10-verbs-ru-january-february.json', 'Учиться vs Изучать', 'Учиться или изучать'),
    ('top-10-verbs-ru-january-february.json', 'Владение & Возраст', 'Владение и возраст'),
    ('cosy-sightings-january-february-new-year.json',
     'Sightings — раздел журнала, где язык перестаёт быть домашним заданием.',
     '«Наблюдения» — раздел журнала, где язык перестаёт быть домашним заданием.'),
    ('cosy-sightings-january-february-new-year.json',
     'Sightings — ещё и проверка списка из ста слов.',
     '«Наблюдения» — ещё и проверка ста цепочек.'),
    ('cosy-sightings-january-february-new-year.json',
     'Sightings выходит в каждом номере.', 'Рубрика выходит в каждом номере.'),
]


def main():
    missing = 0
    for name, old, new in FIXES + BATCH2 + BATCH3 + BATCH4 + BATCH5 + BATCH6:
        path = ROOT / name
        text = path.read_text(encoding='utf-8')
        if old not in text:
            print(f'MISS  {name}: {old[:60]!r}')
            missing += 1
            continue
        path.write_text(text.replace(old, new), encoding='utf-8')
        print(f'ok    {name}: {old[:60]!r}')
    return 1 if missing else 0


if __name__ == '__main__':
    sys.exit(main())
