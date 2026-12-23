# films/ses/anlatim/zaman.json → films/otomobil_zaman.js (tarayıcıdan içe aktarılabilir modül)
import json
z = json.load(open('films/ses/anlatim/zaman.json'))
open('films/otomobil_zaman.js', 'w').write('// Anlatım kayıtlarının süreleri ve sözcük zamanlamaları (ElevenLabs hizalaması). Üreten: tools/ses/zaman.py\nexport const ZAMAN = ' + json.dumps(z, ensure_ascii=False, separators=(',', ':')) + ';\n')
