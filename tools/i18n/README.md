# Translations (8 languages)

The game is written in English; `client/public/i18n/<lang>.json` maps English text to its translation
and `client/src/lib/i18n.ts` swaps the text on the page. To rebuild after adding questions:

1. `cd server && npx tsx scripts/i18n-collect.ts > ../tools/i18n/content.json` (all game content)
2. `python3 -c "import json; json.dump(json.load(open('content.json'))['content'], open('src.json','w'))"`
3. `python3 mt2.py src.json` — offline machine translation with the Argos Translate models
   (`pip install argostranslate`, then install the en→es/pt/fr/de/it/ro/pl/tr packages). Sentences are
   translated one by one; translations that lose numbers, change length a lot or the question mark are
   dropped (that text stays English); film/game/song titles stay as they are.
4. Country names: `countries.json` from CLDR (`Intl.DisplayNames`, see build notes in the commit).
5. Menu and button texts are translated by hand in `ui_hand.py` (they win over machine translation).
6. `python3 build_dicts.py` writes the dictionaries.
