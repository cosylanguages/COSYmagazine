#!/usr/bin/env python3
"""Put the other languages on each verb's own page.

The guide opens with one summary table of ten verbs in five languages, then gives
every verb a page of its own. On that page the reader is conjugating in one language
only, so the strip added here closes each verb with the same verb in the other four:
the dictionary form and the «I» of the present.

Idempotent: the heading marks the inserted blocks, so a second run replaces them.
"""
import json
from pathlib import Path

VERBS = [
    {'en': ('be', 'I am'), 'fr': ('être', 'je suis'), 'it': ('essere', 'io sono'),
     'ru': ('быть', '—'), 'el': ('είμαι', 'είμαι')},
    {'en': ('have', 'I have'), 'fr': ('avoir', 'j’ai'), 'it': ('avere', 'io ho'),
     'ru': ('иметь', 'у меня есть'), 'el': ('έχω', 'έχω')},
    {'en': ('think', 'I think'), 'fr': ('penser', 'je pense'), 'it': ('pensare', 'io penso'),
     'ru': ('думать', 'я думаю'), 'el': ('σκέφτομαι', 'σκέφτομαι')},
    {'en': ('know', 'I know'), 'fr': ('savoir', 'je sais'), 'it': ('sapere', 'io so'),
     'ru': ('знать', 'я знаю'), 'el': ('ξέρω', 'ξέρω')},
    {'en': ('love', 'I love'), 'fr': ('aimer', 'j’aime'), 'it': ('amare', 'io amo'),
     'ru': ('любить', 'я люблю'), 'el': ('αγαπώ', 'αγαπώ')},
    {'en': ('want', 'I want'), 'fr': ('vouloir', 'je veux'), 'it': ('volere', 'io voglio'),
     'ru': ('хотеть', 'я хочу'), 'el': ('θέλω', 'θέλω')},
    {'en': ('work', 'I work'), 'fr': ('travailler', 'je travaille'), 'it': ('lavorare', 'io lavoro'),
     'ru': ('работать', 'я работаю'), 'el': ('δουλεύω', 'δουλεύω')},
    {'en': ('go', 'I go'), 'fr': ('aller', 'je vais'), 'it': ('andare', 'io vado'),
     'ru': ('идти', 'я иду'), 'el': ('πηγαίνω', 'πηγαίνω')},
    {'en': ('can', 'I can'), 'fr': ('pouvoir', 'je peux'), 'it': ('potere', 'io posso'),
     'ru': ('мочь', 'я могу'), 'el': ('μπορώ', 'μπορώ')},
    {'en': ('eat', 'I eat'), 'fr': ('manger', 'je mange'), 'it': ('mangiare', 'io mangio'),
     'ru': ('есть', 'я ем'), 'el': ('τρώω', 'τρώω')},
]

COPY = {
    'ru': {
        'heading': 'В других языках',
        'headers': ['Язык', 'Словарная форма', '«Я» в настоящем'],
        'labels': {'en': 'Англ.', 'fr': 'Франц.', 'it': 'Итал.', 'el': 'Греч.'},
        'others': ('en', 'fr', 'it', 'el'),
    },
    'fr': {
        'heading': 'Dans les autres langues',
        'headers': ['Langue', 'Forme de base', '«\u00a0Je\u00a0» au présent'],
        'labels': {'en': 'Anglais', 'ru': 'Russe', 'it': 'Italien', 'el': 'Grec'},
        'others': ('en', 'ru', 'it', 'el'),
    },
    'it': {
        'heading': 'Nelle altre lingue',
        'headers': ['Lingua', 'Forma base', '«Io» al presente'],
        'labels': {'en': 'Inglese', 'fr': 'Francese', 'ru': 'Russo', 'el': 'Greco'},
        'others': ('en', 'fr', 'ru', 'el'),
    },
    'el': {
        'heading': 'Σε άλλες γλώσσες',
        'headers': ['Γλώσσα', 'Βασικός τύπος', '«Εγώ» στον ενεστώτα'],
        'labels': {'en': 'Αγγλικά', 'fr': 'Γαλλικά', 'ru': 'Ρωσικά', 'it': 'Ιταλικά'},
        'others': ('en', 'fr', 'ru', 'it'),
    },
}

# Russian drops the copula in the present, so that cell is a note, not a form.
OMITTED = {
    'ru': '— (опускается)', 'fr': '— (omis)', 'it': '— (omesso)', 'el': '— (παραλείπεται)',
}

PATHS = {
    'ru': 'content/issues/2027-01/posts/top-10-verbs-ru-january-february.json',
    'fr': 'content/issues/2027-01/posts/top-10-verbs-fr-january-february.json',
    'it': 'content/issues/2027-01/posts/top-10-verbs-it.json',
    'el': 'content/issues/2027-01/posts/top-10-verbs-el.json',
}


def strip_blocks(verb, lang, index):
    copy = COPY[lang]
    rows = []
    for other in copy['others']:
        form, person = verb[other]
        if other == 'ru' and index == 0:
            person = OMITTED[lang]
        rows.append([copy['labels'][other], form, person])
    return [
        {'type': 'heading', 'level': 4, 'text': copy['heading']},
        {
            'type': 'table',
            'headers': copy['headers'],
            'rows': rows,
        },
    ]


def main():
    for lang, path in PATHS.items():
        data = json.loads(Path(path).read_text(encoding='utf-8'))
        heading, headers = COPY[lang]['heading'], COPY[lang]['headers']
        blocks = [b for b in data['blocks']
                  if not (b.get('type') == 'heading' and b.get('text') == heading)
                  and not (b.get('type') == 'table' and b.get('headers') == headers)]
        out, verb_index, section = [], 0, 0
        for block in blocks:
            if block.get('type') == 'heading' and block.get('level') == 3:
                head = (block.get('text') or '').strip()
                if head[:1].isdigit():
                    section += 1
            out.append(block)
            if block.get('type') == 'mistake-card':
                if section != verb_index + 1:
                    raise SystemExit(f'{path}: mistake card {verb_index + 1} sits in section {section}')
                out.extend(strip_blocks(VERBS[verb_index], lang, verb_index))
                verb_index += 1
        if verb_index != 10:
            raise SystemExit(f'{path}: found {verb_index} verb sections, expected 10')
        data['blocks'] = out
        Path(path).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'{lang}: {len(out)} blocks, 10 strips')


if __name__ == '__main__':
    main()
