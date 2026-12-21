import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('oncall-pain')
S = B.single
S('n01', 0, '護理師說病人「新的、性質不同、突然加劇」的痛，要止痛藥。第一步？', ['先到床邊找原因', '直接開 morphine', '開 PRN acetaminophen 就好', '叫病人忍到早上', '給安眠藥'], 0,
  ['**正確**。', '錯。', '錯。', '錯。', '錯。'], '考點：新的痛 vs 已知的痛。')
S('n02', 2, '右小腿骨折打石膏，止痛後仍痛得要命、被動動腳趾就痛。最優先？', ['懷疑腔室症候群：鬆開石膏、抬高到心臟高度、找骨科', '加大 morphine', '抬高到心臟以上很高', '冰敷後明天再看', '加 BZD'], 0,
  ['**正確**。測壓、筋膜切開。', '錯。不能只靠加藥。', '錯。不要過高。', '錯。', '錯。'], '考點：腔室症候群。')
S('n03', 1, '開鴉片類時一定要同時開？', ['軟便劑或瀉劑', 'BZD', 'Meperidine', 'NSAID', '利尿劑'], 0,
  ['**正確**。便秘幾乎一定發生。', '錯。呼吸抑制。', '錯。不建議常規用。', '錯。', '錯。'], '考點：鴉片類配套。')
S('n04', 1, '鴉片類過量：呼吸 6 次/分、針尖瞳孔、叫不醒。處置？', ['Naloxone 0.4–2 mg IV/IM，可重複並觀察再次抑制', 'Flumazenil', '加大 morphine', '等自然清醒', 'Atropine'], 0,
  ['**正確**。naloxone 作用比多數鴉片類短。', '錯。那是 BZD。', '錯。', '錯。', '錯。'], '考點：鴉片類過量。')
S('n05', 1, 'CKD、腸胃道出血風險高的病人輕度疼痛，首選？', ['Acetaminophen', 'Ibuprofen', 'Ketorolac', 'Naproxen', 'Meperidine'], 0,
  ['**正確**。', '錯。NSAID 避免腎差、出血。', '錯。', '錯。', '錯。'], '考點：NSAID 禁忌。')
S('n06', 1, '服用 SSRI 的病人給 tramadol 要注意？', ['血清素症候群、降低癲癇閾值', '高血鉀', '低血糖', '肝炎', '高血壓急症'], 0,
  ['**正確**。', '錯。', '錯。', '錯。', '錯。'], '考點：tramadol。')
S('n07', 1, '術後持續性疼痛最好的給藥方式？', ['定時給藥＋突破性疼痛 PRN、多模式', '只開 PRN', '只用 meperidine', '只靠 NSAID 大劑量', '只開安眠藥'], 0,
  ['**正確**。濃度穩定。', '錯。濃度擺盪。', '錯。', '錯。', '錯。'], '考點：定時＋多模式。')

F = B.flash
F('f01', 0, '新的痛要想？', '胸痛（MI、剝離、PE）、腹痛（穿孔、缺血）、肢體（腔室症候群、缺血、DVT）、頭痛（出血）、背痛（脊髓壓迫）。')
F('f02', 1, '止痛階梯？', '輕：acetaminophen、NSAID；中：ketorolac、tramadol、oxycodone；重：morphine、hydromorphone；神經痛：gabapentin、TCA、duloxetine；避免 meperidine。')
F('f03', 1, '鴉片類安全？', '老人、腎差從低劑量；監測呼吸、鎮靜、SpO₂；軟便劑；不併 BZD；過量 → naloxone。')
B.save()
