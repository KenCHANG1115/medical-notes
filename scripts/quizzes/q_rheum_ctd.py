import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('rheum-other-ctd')
fc = B.fc
W = '錯。'
fc(1, ['錯。約 5–10%。', '錯。以 CD4+ 為主。', '**正確**。', '錯。與 DR3 有關。'], '考點：乾燥症。')
fc(2, ['錯。用 NSAID、HCQ。', '**正確**。', '錯。依淋巴瘤方案。', '錯。用 CCB。'], '考點：腺體外表現治療。')
fc(3, [W, W, W, '**正確**。'], '考點：先驗抗體。')
fc(4, ['常陽性。', '常陽性。', '常陽性。', '**最不會（本題答案）**。'], '考點：乾燥症抗體。')
fc(6, [W, W, W, '**正確**。'], '考點：乾燥症與淋巴瘤。')
fc(7, [W, W, '**正確**。', W], '考點：淚液分泌。')
fc(8, ['**正確**。', W, W, W], '考點：anti-centromere。')
fc(9, ['錯。diffuse 型。', '**正確**。', '錯。limited 型。', '錯。diffuse 型。'], '考點：diffuse vs limited。')
fc(10, ['正確。', '**錯誤（本題答案）**。原發性較輕。', '正確。', '正確。'], '考點：雷諾氏現象。')
B.parsed[11]['ok'] = True
fc(11, ['錯。diffuse 較快。', '**正確**。', W, '錯。anti-topo I 是 diffuse。'], '考點：limited 型 SSc。')
fc(12, [W, '**正確**。', W, W], '考點：CREST＋anti-centromere。')
fc(13, ['**正確**。', W, W, W], '考點：SSc 最常侵犯食道。')
fc(14, [W, W, W, '**正確（FC 答案）**。'], '考點：Harrison：cyclophosphamide 與 MMF 都有效，MMF 副作用較少、一般偏好。')
fc(15, [W, '**正確**。', W, W], '考點：TGF-β 促纖維化。')
fc(16, ['**正確**。第一型冷凝球蛋白。', W, W, W], '考點：骨髓瘤＋寒冷 → 冷凝球蛋白。',
   stem='74 歲多發性骨髓瘤緩解期男性，冬天雙手手指變白後變紫，不久右耳皮膚變黑壞死。下列何種檢查對診斷最有幫助？')
fc(17, ['錯。PM 幾乎只在成人。', '錯。以男性為主。', '**正確**。', '錯。可能與癌症、statin 相關。'], '考點：發炎性肌病變。')
fc(18, [W, W, W, '**正確**。'], '考點：DM 與癌症。')
fc(19, ['**正確**。近端無力＋heliotrope。', W, W, W], '考點：皮肌炎。')
B.parsed[20]['ok'] = True
fc(20, ['**正確**。', '錯。是 IBM。', W, '錯。是 DM。'], '考點：多發性肌炎。')
fc(21, [W, '**正確**。', W, W], '考點：MCTD。')

S = B.single
S('n01', 1, '（改寫自 FC 106 年）2016 ACR/EULAR 原發性乾燥症分類，下列何者「不是」計分條件？', ['關節疼痛', '唇腺切片 focus score ≥ 1', 'anti-Ro/SSA 陽性', 'Schirmer test 異常', '唾液流量下降'], 0,
  ['**正確（本題答案）**。', '3 分。', '3 分。', '1 分。', '1 分。'], '考點：≥ 4 分。')
S('i01', 2, '下圖手指腫脹變硬、PIP 屈曲攣縮。最相關的抗體？', ['anti-centromere', 'anti-dsDNA', 'anti-CCP', 'anti-Jo-1', 'anti-SSB'], 0,
  ['**正確**。侷限型 SSc。', '錯。', '錯。', '錯。', '錯。'], '考點：指端硬化。', img='h372-8.png')
S('i02', 3, '下圖手指關節伸側丘疹、前胸 V 字疹，最可能？', ['皮肌炎', 'SLE', '乾癬', '硬皮症', '濕疹'], 0,
  ['**正確**。Gottron。', '錯。', '錯。', '錯。', '錯。'], '考點：DM 皮膚。', img='h377-1.png')

F = B.flash
F('f01', 1, '乾燥症？', 'anti-SSA/SSB、Schirmer、唇腺切片；HLA-DR3；關節炎非侵蝕；NHL 風險。')
F('f02', 2, 'SSc？', 'limited：anti-centromere、CREST、鈣化、PAH；diffuse：anti-Scl-70、ILD、腎危象、攣縮；最常食道；TGF-β。')
F('f03', 3, '肌病變？', 'DM：heliotrope、Gottron、癌症；PM：CD8+、成人；IBM：老年男性；statin 壞死性。')
F('f04', 4, 'MCTD？', 'anti-U1 RNP。')
B.save(allow_skip=(5,))
