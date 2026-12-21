import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('oncall-nausea-vomiting')
S = B.single
S('n01', 4, '大腸癌術後第 3 天，吐 4 次、腹脹、沒排氣、高頻腸音，X 光多個氣液面。下列何者「不」應做？', ['給 metoclopramide 止吐', '禁食', '鼻胃管減壓', '輸液、驗電解質', '通知外科'], 0,
  ['**不應做（本題答案）**。腸阻塞禁用促蠕動藥。', '應做。', '應做。', '應做。', '應做。'], '考點：腸阻塞。')
S('n02', 4, '吃 warfarin 的 60 歲男性頭很痛、吐 3 次、有點想睡。最可能？', ['腦出血', '腸胃炎', '胃輕癱', '暈車', '焦慮'], 0,
  ['**正確**。GCS、腦部 CT、INR、反轉抗凝。', '錯。', '錯。', '錯。', '錯。'], '考點：顱內壓上升。')
S('n03', 4, '75 歲吃 digoxin，一直吐、心跳 52、肌酸酐上升。要想到？', ['Digoxin 中毒', '病毒性腸胃炎', '暈車', '妊娠劇吐', '胃食道逆流'], 0,
  ['**正確**。驗濃度、K、停藥。', '錯。', '錯。', '錯。', '錯。'], '考點：藥物中毒。')
S('n04', 3, '巴金森病人噁心嘔吐，下列哪個止吐藥應避免？', ['Metoclopramide／prochlorperazine', 'Ondansetron', '輸液', '停致吐藥', '補鉀'], 0,
  ['**正確**。多巴胺拮抗劑。', '錯。', '錯。', '錯。', '錯。'], '考點：止吐藥禁忌。')
S('n05', 3, '眩暈、暈車造成的嘔吐，依機轉首選？', ['抗組織胺（meclizine）或 scopolamine', 'Ondansetron', 'Dexamethasone', 'Lorazepam', 'Octreotide'], 0,
  ['**正確**。H1、M1。', '錯。', '錯。', '錯。', '錯。'], '考點：依原因選止吐藥。')
S('n06', 3, '給 prochlorperazine 後眼球上吊、頸部扭轉。處置？', ['Diphenhydramine 或 benztropine IV', '再加 prochlorperazine', 'Haloperidol', 'Metoclopramide', '觀察即可'], 0,
  ['**正確**。急性肌張力不全。', '錯。', '錯。', '錯。', '錯。'], '考點：錐體外症狀。')
S('n07', 2, '多種止吐藥合併使用時最要追蹤？', ['QTc', '血小板', '肝指數', 'TSH', '尿酸'], 0,
  ['**正確**。ondansetron、haloperidol 等延長 QT。', '錯。', '錯。', '錯。', '錯。'], '考點：QTc。')
S('n08', 1, '吐出物有糞臭味，最可能？', ['遠端腸阻塞', '食道無弛緩症', '胃輕癱', '幽門阻塞', '前庭問題'], 0,
  ['**正確**。', '錯。未消化食物。', '錯。', '錯。', '錯。'], '考點：嘔吐性質。')

F = B.flash
F('f01', 0, '嘔吐危險原因？', '腸阻塞、顱內壓（抗凝腦出血）、MI、DKA/尿毒/高鈣/腎上腺、吐血、藥物中毒（digoxin）、胰膽闌尾、懷孕。')
F('f02', 3, '依原因選止吐？', 'CTZ：prochlorperazine、haloperidol、metoclopramide；腸胃道：ondansetron；內耳：meclizine、scopolamine；焦慮：lorazepam；胃排空慢：metoclopramide。')
F('f03', 2, '支持療法？', '電解質（低鉀、代謝性鹼中毒要補）、輸液；腸阻塞禁食鼻胃管；意識差側躺抽吸。')
B.save()
