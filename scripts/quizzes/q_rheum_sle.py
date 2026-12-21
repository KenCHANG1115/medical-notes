import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('rheum-sle-aps')
fc = B.fc
W = '錯。'
fc(1, ['有幫助。', '有幫助。', '**最無幫助（本題答案）**。缺乏特異性。', '有幫助。可評估狼瘡腎炎。'], '考點：SLE 確診。')
fc(2, ['有幫助。', '有幫助。', '有幫助。', '**幫助最小（本題答案）**。乾燥症較常見。'], '考點：SLE 檢驗。')
fc(3, [W, '**正確**。anti-dsDNA＋光過敏。', '錯。anti-SSB 也可見於 SLE。', W], '考點：anti-dsDNA 對 SLE 特異。')
fc(4, [W, W, '**正確**。', W], '考點：三系血球低＋腎炎 → 驗 ANA。')
fc(5, ['錯。最特異是 anti-Sm。', '錯。anti-histone 是藥物性狼瘡。', '錯。psychosis 與 anti-ribosomal P 相關。', '**正確**。'], '考點：SLE 抗體。')
fc(6, [W, W, '**正確**。', W], '考點：ANA 陽性＋腎炎 → anti-dsDNA。')
fc(7, ['**正確**。敏感度最高。', W, '錯。特異但敏感度較低。', W], '考點：ANA 篩檢。')
fc(8, ['**正確**。約 40–50%。', '錯。約 1–2%。', '錯。', W], '考點：NPSLE。')
fc(9, ['**正確**。SLE 是多基因自體免疫。', '錯。自體發炎。', '錯。自體發炎。', '錯。自體發炎。'], '考點：自體免疫 vs 自體發炎。')
fc(10, ['錯。要非侵蝕性關節炎。', W, '**正確**。', W], '考點：1997 ACR 準則。')
fc(11, ['可能。Class IV。', '**最不可能（本題答案）**。', '可能。Class V。', '可能。'], '考點：狼瘡腎炎分型。')
fc(12, ['正確。', '正確。', '正確。', '**錯誤（本題答案）**。anti-dsDNA 常用來評估腎炎活性。'], '考點：狼瘡腎炎治療。')
fc(13, ['**最不適用（本題答案）**。腎毒性。', '可。', '可。', '可。'], '考點：腎功能不全避用 cyclosporine。')
fc(14, ['錯。dexamethasone 易穿透胎盤。', '**正確**。', '錯。HCQ 不宜停。', W], '考點：SLE 懷孕。')
fc(15, [W, '**正確**。', W, W], '考點：tacrolimus 更易糖尿病。')
B.parsed[17]['ok'] = True
fc(17, ['有幫助。', '**最無幫助（本題答案）**。與 ITP 相關。', '有幫助。', '有幫助。'], '考點：APS 三種抗體。', sec=5,
   stem='33 歲女性反覆流產 3 次（兩次 8–9 週、一次 16 週），血小板 91,000。下列何項檢驗對確立診斷最無幫助？')
fc(18, ['正確。', '**錯誤（本題答案）**。混合後通常不會完全矯正。', '正確。', '正確。'], '考點：lupus anticoagulant。', sec=5)
fc(19, ['**正確**。', W, W, W], '考點：APS 與血小板低下。', sec=5)
B.parsed[20]['ok'] = True
fc(20, ['**正確**。aPTT 延長卻血栓 → LA。', W, W, W], '考點：LA。', sec=5,
   stem='36 歲女性無病史、未服藥，深層靜脈栓塞；血小板 123,000、PT INR 1.1、aPTT 55 秒（control 28）。最優先要做的檢查？')
fc(21, [W, '**正確**。篩檢 LA。', W, W], '考點：APS 篩檢。', sec=5)

S = B.single
S('n01', 4, '（改寫自 FC 105 年）下列何者「不是」cyclosporine 的常見副作用？', ['低血壓', '高血壓', '腎毒性', '高血脂', '多毛'], 0,
  ['**正確（本題答案）**。是高血壓。', '是。', '是。', '是。', '是。'], '考點：Harrison 也列 glucose intolerance。')
S('i01', 3, '下圖狼瘡腎炎分型中，「上皮下沉積、無白血球浸潤」是哪一型？', ['Class V', 'Class I', 'Class II', 'Class III', 'Class IV'], 0,
  ['**正確**。膜性。', '錯。系膜沉積。', '錯。系膜增生。', '錯。內皮下。', '錯。內皮下、瀰漫。'], '考點：狼瘡腎炎分型。', img='h368-3.png')
S('i02', 2, '下圖 E 的蝶形紅斑，以下何者正確？', ['有光敏感、不跨過鼻唇溝', '一定結疤', '只見於 RA', '要 anti-CCP 確診', '與 SLE 無關'], 0,
  ['**正確**。', '錯。盤狀狼瘡才結疤。', '錯。', '錯。', '錯。'], '考點：SLE 皮膚表現。', img='h368-2.png')

F = B.flash
F('f01', 1, 'SLE 抗體？', 'ANA 最敏感；anti-dsDNA、anti-Sm 特異；anti-histone 藥物性狼瘡；anti-ribosomal P psychosis；anti-dsDNA 追腎炎活性。')
F('f02', 3, '狼瘡腎炎？', 'Class III/IV 內皮下 → 類固醇脈衝＋cyclophosphamide 或 MMF；Class V 上皮下；腎功能差避 cyclosporine。')
F('f03', 4, 'SLE 懷孕？', '繼續 HCQ；prednisolone 不換 dexamethasone；MMF 致畸。')
F('f04', 5, 'APS？', 'LA、anticardiolipin、anti-β2GPI；aPTT 延長但血栓、混合不矯正；流產、血小板低下、VDRL 偽陽性。')
B.save(allow_skip=(16,))
