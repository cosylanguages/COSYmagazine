#!/usr/bin/env python3
"""Localize the taxonomy chrome in the non-English Top 100 articles.

The vocabulary is already in the target language; this pass removes the
remaining English `.lex-theme` labels, section headings and cross-link banner.
Run once, then review the JSON diff. The lists below are also the glossary for
future Top 100 variants.
"""
import json
import re
from pathlib import Path

LABELS = [
    'Daily Verbs', 'General Adjectives', 'Adjectives', 'Expressions',
    'Places Transport', 'Food Drink', 'House Furniture', 'Nationalities',
    'Verbs', 'Common Nouns', 'Time', 'Family', 'Body Health', 'School',
    'Animals', 'Numbers', 'Adverbs Connectors', 'Clothes', 'Jobs', 'Pronouns',
    'Weather', 'Geography', 'Feelings', 'Colors', 'Prepositions', 'Objects',
    'Communication', 'Actions', 'Shopping', 'Recreation', 'Technology',
    'Quantity', 'Properties', 'Auxiliary Verbs', 'Greetings',
]

TRANSLATIONS = {
    'fr': [
        'Verbes du quotidien', 'Adjectifs généraux', 'Adjectifs', 'Expressions',
        'Lieux et transports', 'Nourriture et boissons', 'Maison et meubles', 'Nationalités',
        'Verbes', 'Noms communs', 'Temps', 'Famille', 'Corps et santé', 'École',
        'Animaux', 'Nombres', 'Adverbes et connecteurs', 'Vêtements', 'Métiers', 'Pronoms',
        'Météo', 'Géographie', 'Émotions', 'Couleurs', 'Prépositions', 'Objets',
        'Communication', 'Actions', 'Achats', 'Loisirs', 'Technologie',
        'Quantité', 'Propriétés', 'Verbes auxiliaires', 'Salutations',
    ],
    'es': [
        'Verbos diarios', 'Adjetivos generales', 'Adjetivos', 'Expresiones',
        'Lugares y transporte', 'Comida y bebida', 'Casa y muebles', 'Nacionalidades',
        'Verbos', 'Sustantivos comunes', 'Tiempo', 'Familia', 'Cuerpo y salud', 'Escuela',
        'Animales', 'Números', 'Adverbios y conectores', 'Ropa', 'Trabajos', 'Pronombres',
        'Tiempo atmosférico', 'Geografía', 'Sentimientos', 'Colores', 'Preposiciones', 'Objetos',
        'Comunicación', 'Acciones', 'Compras', 'Ocio', 'Tecnología',
        'Cantidad', 'Propiedades', 'Verbos auxiliares', 'Saludos',
    ],
    'de': [
        'Verben des Alltags', 'Allgemeine Adjektive', 'Adjektive', 'Ausdrücke',
        'Orte und Verkehr', 'Essen und Trinken', 'Haus und Möbel', 'Nationalitäten',
        'Verben', 'Allgemeine Substantive', 'Zeit', 'Familie', 'Körper und Gesundheit', 'Schule',
        'Tiere', 'Zahlen', 'Adverbien und Konnektoren', 'Kleidung', 'Berufe', 'Pronomen',
        'Wetter', 'Geografie', 'Gefühle', 'Farben', 'Präpositionen', 'Gegenstände',
        'Kommunikation', 'Handlungen', 'Einkaufen', 'Freizeit', 'Technologie',
        'Menge', 'Eigenschaften', 'Hilfsverben', 'Begrüßungen',
    ],
    'it': [
        'Verbi quotidiani', 'Aggettivi generali', 'Aggettivi', 'Espressioni',
        'Luoghi e trasporti', 'Cibo e bevande', 'Casa e mobili', 'Nazionalità',
        'Verbi', 'Nomi comuni', 'Tempo', 'Famiglia', 'Corpo e salute', 'Scuola',
        'Animali', 'Numeri', 'Avverbi e connettivi', 'Vestiti', 'Mestieri', 'Pronomi',
        'Meteo', 'Geografia', 'Emozioni', 'Colori', 'Preposizioni', 'Oggetti',
        'Comunicazione', 'Azioni', 'Acquisti', 'Tempo libero', 'Tecnologia',
        'Quantità', 'Proprietà', 'Verbi ausiliari', 'Saluti',
    ],
    'pt': [
        'Verbos do dia a dia', 'Adjetivos gerais', 'Adjetivos', 'Expressões',
        'Lugares e transportes', 'Comida e bebida', 'Casa e móveis', 'Nacionalidades',
        'Verbos', 'Substantivos comuns', 'Tempo', 'Família', 'Corpo e saúde', 'Escola',
        'Animais', 'Números', 'Advérbios e conectores', 'Roupas', 'Profissões', 'Pronomes',
        'Tempo atmosférico', 'Geografia', 'Sentimentos', 'Cores', 'Preposições', 'Objetos',
        'Comunicação', 'Ações', 'Compras', 'Lazer', 'Tecnologia',
        'Quantidade', 'Propriedades', 'Verbos auxiliares', 'Saudações',
    ],
    'ru': [
        'Глаголы на каждый день', 'Общие прилагательные', 'Прилагательные', 'Выражения',
        'Места и транспорт', 'Еда и напитки', 'Дом и мебель', 'Национальности',
        'Глаголы', 'Нарицательные существительные', 'Время', 'Семья', 'Тело и здоровье', 'Школа',
        'Животные', 'Числа', 'Наречия и связки', 'Одежда', 'Профессии', 'Местоимения',
        'Погода', 'География', 'Чувства', 'Цвета', 'Предлоги', 'Предметы',
        'Общение', 'Действия', 'Покупки', 'Отдых', 'Технологии',
        'Количество', 'Свойства', 'Вспомогательные глаголы', 'Приветствия',
    ],
    'el': [
        'Καθημερινά ρήματα', 'Γενικά επίθετα', 'Επίθετα', 'Εκφράσεις',
        'Μέρη και μεταφορές', 'Φαγητό και ποτό', 'Σπίτι και έπιπλα', 'Εθνικότητες',
        'Ρήματα', 'Κοινά ουσιαστικά', 'Χρόνος', 'Οικογένεια', 'Σώμα και υγεία', 'Σχολείο',
        'Ζώα', 'Αριθμοί', 'Επιρρήματα και σύνδεσμοι', 'Ρούχα', 'Επαγγέλματα', 'Αντωνυμίες',
        'Καιρός', 'Γεωγραφία', 'Συναισθήματα', 'Χρώματα', 'Προθέσεις', 'Αντικείμενα',
        'Επικοινωνία', 'Ενέργειες', 'Ψώνια', 'Ψυχαγωγία', 'Τεχνολογία',
        'Ποσότητα', 'Ιδιότητες', 'Βοηθητικά ρήματα', 'Χαιρετισμοί',
    ],
    'hy': [
        'Ամենօրյա բայեր', 'Ընդհանուր ածականներ', 'Ածականներ', 'Արտահայտություններ',
        'Վայրեր և տրանսպորտ', 'Սնունդ և խմիչք', 'Տուն և կահույք', 'Ազգություններ',
        'Բայեր', 'Ընդհանուր գոյականներ', 'Ժամանակ', 'Ընտանիք', 'Մարմին և առողջություն', 'Դպրոց',
        'Կենդանիներ', 'Թվեր', 'Մակբայներ և կապեր', 'Հագուստ', 'Մասնագիտություններ', 'Դերանուններ',
        'Եղանակ', 'Աշխարհագրություն', 'Զգացմունքներ', 'Գույներ', 'Նախդիրներ', 'Առարկաներ',
        'Հաղորդակցություն', 'Գործողություններ', 'Գնումներ', 'Ժամանց', 'Տեխնոլոգիա',
        'Քանակ', 'Հատկություններ', 'Օժանդակ բայեր', 'Ողջույններ',
    ],
    'ka': [
        'ყოველდღიური ზმნები', 'ზოგადი ზედსართავები', 'ზედსართავები', 'გამოთქმები',
        'ადგილები და ტრანსპორტი', 'საკვები და სასმელი', 'სახლი და ავეჯი', 'ეროვნებები',
        'ზმნები', 'საერთო არსებითი სახელები', 'დრო', 'ოჯახი', 'სხეული და ჯანმრთელობა', 'სკოლა',
        'ცხოველები', 'რიცხვები', 'ზმნიზედები და კავშირები', 'ტანსაცმელი', 'პროფესიები', 'ნაცვალსახელები',
        'ამინდი', 'გეოგრაფია', 'გრძნობები', 'ფერები', 'წინდებულები', 'საგნები',
        'კომუნიკაცია', 'მოქმედებები', 'შოპინგი', 'დასვენება', 'ტექნოლოგია',
        'რაოდენობა', 'თვისებები', 'დამხმარე ზმნები', 'მისალმებები',
    ],
    'tt': [
        'Көндәлек фигыльләр', 'Гомуми сыйфатлар', 'Сыйфатлар', 'Әйтемнәр',
        'Урыннар һәм транспорт', 'Ашамлык һәм эчемлекләр', 'Йорт һәм җиһаз', 'Милләтләр',
        'Фигыльләр', 'Гомуми исемнәр', 'Вакыт', 'Гаилә', 'Тән һәм сәламәтлек', 'Мәктәп',
        'Хайваннар', 'Саннар', 'Рәвешләр һәм бәйләгечләр', 'Кием', 'Һөнәрләр', 'Алмашлыклар',
        'Һава торышы', 'География', 'Хисләр', 'Төсләр', 'Бәйләгечләр', 'Әйберләр',
        'Аралашу', 'Гамәлләр', 'Сатып алу', 'Ял', 'Технология',
        'Күләм', 'Үзлекләр', 'Ярдәмче фигыльләр', 'Сәламләүләр',
    ],
    'ba': [
        'Көндәлек ҡылымдар', 'Дөйөм сифаттар', 'Сифаттар', 'Әйтемдәр',
        'Урындар һәм транспорт', 'Аҙыҡ-түлек һәм эсемлектәр', 'Йорт һәм йыһаз', 'Милләттәр',
        'Ҡылымдар', 'Дөйөм исемдәр', 'Ваҡыт', 'Ғаилә', 'Тән һәм һаулыҡ', 'Мәктәп',
        'Хайуандар', 'Һандар', 'Рәүеш һәм бәйләүестәр', 'Кейем', 'Һөнәрҙәр', 'Алмаштар',
        'Һауа торошо', 'География', 'Хис-тойғолар', 'Төҫтәр', 'Предлогтар', 'Әйберҙәр',
        'Аралашыу', 'Ғәмәлдәр', 'Һатып алыу', 'Ял', 'Технология',
        'Күләм', 'Үҙсәнлектәр', 'Ярҙамсы ҡылымдар', 'Сәләмләүҙәр',
    ],
    'br': [
        'Verboù pemdez', 'Anvioù-gwan hollek', 'Anvioù-gwan', 'Eztaolioù',
        "Lec'hioù ha treuzdougerezh", 'Boued ha died', 'Ti ha meubl', 'Broadelezhioù',
        'Verboù', 'Anvioù-kadarn boutin', 'Amzer', 'Familh', "Korf ha yec'hed", 'Skol',
        'Loened', 'Niveroù', 'Adverboù ha liammoù', 'Dilhad', 'Micherioù', 'Rakgerioù',
        'Meteo', 'Douaroniezh', 'Santimantoù', 'Livioù', 'Araogennoù', 'Traoù',
        'Kemennadur', 'Oberoù', 'Preneoù', 'Dudi', 'Teknologiezh',
        'Kementad', 'Perzhioù', 'Verboù skoazell', 'Saludoù',
    ],
}

assert all(len(values) == len(LABELS) for values in TRANSLATIONS.values())

ITEM_LABELS = {
    'fr': 'éléments',
    'es': 'elementos',
    'de': 'Einträge',
    'it': 'elementi',
    'pt': 'itens',
    'ru': 'элементов',
    'el': 'στοιχεία',
    'hy': 'տարր',
    'ka': 'ელემენტი',
    'tt': 'элемент',
    'ba': 'элемент',
    'br': 'elfennoù',
}

assert set(ITEM_LABELS) == set(TRANSLATIONS)

HEADINGS = {
    'fr': ('noms essentiels en français', 'verbes essentiels en français', 'adjectifs essentiels en français', 'expressions et phrases essentielles en français'),
    'es': ('sustantivos esenciales en español', 'verbos esenciales en español', 'adjetivos esenciales en español', 'expresiones y frases esenciales en español'),
    'de': ('wichtige deutsche Substantive', 'wichtige deutsche Verben', 'wichtige deutsche Adjektive', 'wichtige deutsche Ausdrücke und Wendungen'),
    'it': ('sostantivi essenziali in italiano', 'verbi essenziali in italiano', 'aggettivi essenziali in italiano', 'espressioni e frasi essenziali in italiano'),
    'pt': ('substantivos essenciais em português', 'verbos essenciais em português', 'adjetivos essenciais em português', 'expressões e frases essenciais em português'),
    'ru': ('основных русских существительных', 'основных русских глаголов', 'основных русских прилагательных', 'основных русских выражений и фраз'),
    'el': ('βασικά ελληνικά ουσιαστικά', 'βασικά ελληνικά ρήματα', 'βασικά ελληνικά επίθετα', 'βασικές ελληνικές εκφράσεις και φράσεις'),
    'hy': ('հիմնական հայերեն գոյականներ', 'հիմնական հայերեն բայեր', 'հիմնական հայերեն ածականներ', 'հիմնական հայերեն արտահայտություններ և դարձվածքներ'),
    'ka': ('ძირითადი ქართული არსებითი სახელი', 'ძირითადი ქართული ზმნა', 'ძირითადი ქართული ზედსართავი', 'ძირითადი ქართული გამოთქმა და ფრაზა'),
    'tt': ('төп татар исеме', 'төп татар фигыле', 'төп татар сыйфаты', 'төп татар әйтеме һәм фразасы'),
    'ba': ('төп башҡорт исеме', 'төп башҡорт ҡылымы', 'төп башҡорт сифаты', 'төп башҡорт әйтеме һәм фразаһы'),
    'br': ('anv-kadarn pouezus e brezhoneg', 'verb pouezus e brezhoneg', 'anv-gwan pouezus e brezhoneg', 'eztaol hag arnodenn pouezus e brezhoneg'),
}

BANNER = {
    'fr': ("🌍 Vous cherchez le guide maître des 14 langues\u00a0?", "Explorez l’arbre sémantique unifié des 100 chaînes A1 dans les 14 langues cibles COSYlanguages, avec objectifs et liens directs vers COSYdictionary\u00a0!", "Voir le guide des 14 langues ➔"),
    'es': ("🌍 ¿Buscas la guía maestra de los 14 idiomas?", "Explora el árbol semántico unificado de las 100 cadenas A1 en los 14 idiomas meta de COSYlanguages, con objetivos y enlaces directos a COSYdictionary.", "Ver la guía de 14 idiomas ➔"),
    'de': ("🌍 Suchst du den Meisterleitfaden für 14 Sprachen?", "Entdecke den einheitlichen semantischen Baum der 100 A1-Ketten in allen 14 COSYlanguages-Zielsprachen – mit Meilensteinen und direkten COSYdictionary-Links.", "Zum 14-Sprachen-Leitfaden ➔"),
    'it': ("🌍 Cerchi la guida maestra delle 14 lingue?", "Esplora l’albero semantico unificato delle 100 catene A1 in tutte le 14 lingue target COSYlanguages, con obiettivi e collegamenti diretti a COSYdictionary.", "Vai alla guida delle 14 lingue ➔"),
    'pt': ("🌍 Procura o guia mestre das 14 línguas?", "Explore a árvore semântica unificada das 100 cadeias A1 nas 14 línguas-alvo COSYlanguages, com metas e ligações diretas ao COSYdictionary.", "Ver o guia das 14 línguas ➔"),
    'ru': ("🌍 Ищете главный путеводитель по 14 языкам?", "Исследуйте единое семантическое древо из 100 цепочек A1 на всех 14 целевых языках COSYlanguages — с целями и прямыми ссылками на COSYdictionary.", "Открыть путеводитель по 14 языкам ➔"),
    'el': ("🌍 Ψάχνετε τον κύριο οδηγό των 14 γλωσσών;", "Εξερευνήστε το ενιαίο σημασιολογικό δέντρο των 100 αλυσίδων A1 σε όλες τις 14 γλώσσες-στόχους COSYlanguages, με στόχους και άμεσους συνδέσμους στο COSYdictionary.", "Δείτε τον οδηγό των 14 γλωσσών ➔"),
    'hy': ("🌍 Փնտրո՞ւմ եք 14 լեզուների գլխավոր ուղեցույցը։", "Բացահայտեք 100 շղթաների միասնական իմաստային ծառը A1 մակարդակում՝ COSYlanguages-ի բոլոր 14 թիրախ լեզուներով, նպատակներով և ուղիղ հղումներով դեպի COSYdictionary։", "Դիտել 14 լեզուների ուղեցույցը ➔"),
    'ka': ("🌍 ეძებთ 14 ენის მთავარ გზამკვლევს?", "აღმოაჩინეთ 100 ჯაჭვის ერთიანი სემანტიკური ხე A1 დონეზე COSYlanguages-ის 14 სამიზნე ენაზე, ეტაპებითა და პირდაპირი ბმულებით COSYdictionary-ზე.", "14 ენის გზამკვლევის ნახვა ➔"),
    'tt': ("🌍 14 телнең төп юл күрсәткечен эзлисезме?", "COSYlanguages-ның 14 максат телендә 100 чылбырлы A1 бердәм семантик агачын карагыз: этаплар һәм COSYdictionary-га туры сылтамалар белән.", "14 тел юл күрсәткечен карау ➔"),
    'ba': ("🌍 14 телдең төп юл күрһәткесен эҙләйһегеҙме?", "COSYlanguages-ның 14 маҡсат телендә 100 сылбырлы A1 берҙәм семантик ағасын ҡарағыҙ: этаптар һәм COSYdictionary-ға тура һылтанмалар менән.", "14 тел юл күрһәткесен ҡарау ➔"),
    'br': ("🌍 O klask levr-ren 14 yezh?", "Furchit gwezenn semantek unvan an 100 chadenn A1 e 14 yezh pal COSYlanguages, gant palioù ha liammoù eeun da COSYdictionary.", "Gwelet levr-ren ar 14 yezh ➔"),
}

SECTION_MARKS = [('Nouns', '🏛️ 1.'), ('Verbs', '⚡ 2.'), ('Adjectives', '🎨 3.'), ('Expressions & Phrases', '💬 4.')]

TAGS = {
    'fr': ('Français', 'Vocabulaire'), 'es': ('Español', 'Vocabulario'),
    'de': ('Deutsch', 'Wortschatz'), 'it': ('Italiano', 'Vocabolario'),
    'pt': ('Português', 'Vocabulário'), 'ru': ('Русский', 'Лексика'),
    'el': ('Ελληνικά', 'Λεξιλόγιο'), 'hy': ('Հայերեն', 'Բառապաշար'),
    'ka': ('ქართული', 'ლექსიკა'), 'tt': ('Татарча', 'Сүзлек'),
    'ba': ('Башҡортса', 'Һүҙлек'), 'br': ('Brezhoneg', 'Geriaoueg'),
}

LANG_NAMES_EN = {
    'fr': 'French', 'es': 'Spanish', 'de': 'German', 'it': 'Italian',
    'pt': 'Portuguese', 'ru': 'Russian', 'el': 'Greek', 'hy': 'Armenian',
    'ka': 'Georgian', 'tt': 'Tatar', 'ba': 'Bashkir', 'br': 'Breton',
}


def localize(text, lang):
    for source, target in zip(LABELS, TRANSLATIONS[lang]):
        text = text.replace(f'<span class="lex-theme">{source}</span>', f'<span class="lex-theme">{target}</span>')
    for idx, (label, mark) in enumerate(SECTION_MARKS):
        pattern = re.compile(rf'<h2>{re.escape(mark)} Top 100 \((\d+)\) Essential \w[\w ]*? {re.escape(label)} \(A1\)</h2>')
        text = pattern.sub(lambda match: f'<h2>{mark} 100 {HEADINGS[lang][idx]} ({match.group(1)}) (A1)</h2>', text)
    text = re.sub(
        r'(<span class="cat-badge">)(\d+)\s+Items(</span>)',
        lambda match: f'{match.group(1)}{match.group(2)} {ITEM_LABELS[lang]}{match.group(3)}',
        text,
    )
    question, description, button = BANNER[lang]
    text = text.replace('🌍 Looking for the 14-Language Master Guide?', question)
    text = text.replace('Explore the unified 100-chain A1 Semantic Knowledge Tree across all 14 COSYlanguages target languages with milestone goals and COSYdictionary live linkage!', description)
    text = text.replace('View Master 14-Lang Guide ➔', button)
    return text


def main():
    count = 0
    for path in Path('content').rglob('top-100-a1-*.json'):
        data = json.loads(path.read_text())
        lang = data.get('language')
        if lang not in TRANSLATIONS:
            continue
        data['blocks'][0]['text'] = localize(data['blocks'][0]['text'], lang)
        data['tags'] = [
            TAGS[lang][1] if tag == 'Vocabulary'
            else TAGS[lang][0] if tag in (LANG_NAMES_EN[lang], TAGS[lang][0])
            else tag
            for tag in data.get('tags', [])
        ]
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2))
        count += 1
    print(f'localized {count} Top 100 article bodies')


if __name__ == '__main__':
    main()
