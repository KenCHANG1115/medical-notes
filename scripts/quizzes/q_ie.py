import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('infective-endocarditis')
fc = B.fc
fc(1, ['錯。', '錯。', '錯。', '**正確**。早期 PVE（< 2 個月）= 院內菌：CoNS、S. aureus。'], '考點：晚期 PVE（> 12 個月）像社區原生瓣：鏈球菌。')
fc(2, ['**正確**。PWID → 三尖瓣、S. aureus（常 MRSA）。', '錯。', '錯。', '錯。'], '考點：靜脈藥癮 → 右側 IE、S. aureus。')
fc(3, ['錯。', '錯。', '**正確**。三尖瓣 IE → 敗血性肺栓塞 → 多發結節浸潤。', '錯。'], '考點：PWID + 肺部多發浸潤 → S. aureus 三尖瓣 IE。')
fc(6, ['屬於典型菌。', '屬於（社區感染）。', '**不屬於（本題答案）**。舊版 Duke：腸球菌要社區感染、無原發灶才算。', '屬於：Coxiella 單套或 IgG > 1:800 即主要條件。'], '考點：📌 2023 Duke-ISCVID 已把 E. faecalis 不論來源列為典型菌。')
fc(7, ['錯。penicillin 半衰期短要 **q4h**。', '**正確**。', '錯。有 15 mm 贅生物 + MR，不能說不需考慮手術。', '錯。ampicillin + gentamicin 是腸球菌處方。'], '考點：VGS → penicillin G 200–300 萬單位 q4h 或 ceftriaxone 2 g qd，4 週。')
fc(9, ['**不需要（本題答案）**。MVP（不論有無 MR）、BAV、HCM 都不需要。', '需要。', '需要。', '需要。'], '考點：只有最高風險 + 動到牙齦或穿破口腔黏膜的牙科處置才預防。')
S = B.single
S('n01', 2, '關於 IE 的周邊徵象，何者正確？', ['Janeway lesion 不痛、在手掌腳底，屬血管現象', 'Osler 結節不痛，屬血管現象', 'Roth 斑屬血管現象', '周邊徵象出現在大多數病人', 'Janeway 屬免疫現象'], 0,
  ['**正確**。', '錯。Osler **會痛**、指腹、**免疫**現象。', '錯。免疫現象。', '錯。只有 2–15%。', '錯。'], '考點：Duke 次要條件——血管現象（Janeway、栓塞）vs 免疫現象（Osler、Roth、GN、RF）。')
S('n02', 2, 'IE 病人心電圖出現新的 PR 延長，最應懷疑？', ['主動脈瓣周膿瘍侵犯傳導系統', '藥物副作用', '電解質異常', '迷走神經張力高', '二尖瓣贅生物'], 0,
  ['**正確**。往心室中隔侵犯 → 房室阻斷；是手術適應症。', '錯。', '錯。', '錯。', '錯。'], '考點：瓣周感染（膿瘍、瘻管、傳導阻滯）→ 手術；TEE 是瓣周膿瘍首選。')
S('n03', 1, 'S. gallolyticus（S. bovis）IE 確診後，應額外安排？', ['大腸鏡', '膀胱鏡', '牙科檢查即可', '腦部 MRI', '骨髓切片'], 0,
  ['**正確**。腸胃道入侵 → 找大腸腫瘤。', '錯。腸球菌才想泌尿道。', '錯。VGS 才想口腔。', '錯。', '錯。'], '考點：入侵途徑——口腔 VGS｜皮膚葡萄球菌｜上呼吸道 HACEK｜腸胃道 S. bovis｜泌尿道腸球菌。')
S('n04', 3, '血行動力穩定的亞急性 IE 懷疑病人，血液培養的做法？', ['抽 3 套後先等培養結果再給抗生素', '只抽 1 套就給抗生素', '先給抗生素再抽', '不需培養，直接 TEE', '抽 3 套後立即給抗生素'], 0,
  ['**正確**。穩定的亞急性先等培養。', '錯。', '錯。', '錯。', '錯。敗血症或不穩定時才抽完立即給。'], '考點：3 套（每套兩瓶、每瓶 10 mL）；S. aureus 菌血症常規做心臟超音波。')
S('n05', 4, 'MSSA 左側原生瓣 IE，首選治療？', ['nafcillin／oxacillin 或 cefazolin ≥ 6 週，不加 gentamicin', 'vancomycin 2 週', 'ceftriaxone 4 週', 'nafcillin + gentamicin 全程', 'ampicillin + ceftriaxone'], 0,
  ['**正確**。', '錯。MSSA 用 β-lactam 優於 vancomycin。', '錯。HACEK 用。', '錯。加 gentamicin 增加腎毒性無益。', '錯。腸球菌用。'], '考點：單純右側 MSSA 可 2 週（不能用 vancomycin）；MRSA → vancomycin 或 daptomycin。')
S('n06', 4, '腸球菌 IE 的治療，何者正確？', ['ampicillin + gentamicin 或 ampicillin + ceftriaxone，4–6 週', 'ceftriaxone 單用', 'cefazolin 單用', 'penicillin G 2 週', 'vancomycin + rifampin'], 0,
  ['**正確**。', '錯。頭孢菌素單用無效，要合併才殺菌。', '錯。', '錯。', '錯。'], '考點：腸球菌要合併治療才殺菌。')
S('n07', 5, 'IE 最主要的手術適應症？', ['瓣膜功能異常造成的心衰竭', '贅生物 5 mm', '發燒 3 天', '血液培養陽性', '腎功能異常'], 0,
  ['**正確**。越嚴重獲益越少 → 不要拖。', '錯。> 10 mm 可動才考慮。', '錯。最佳抗生素 1 週仍菌血症或發燒才是。', '錯。', '錯。'], '考點：其他適應症——瓣周感染、持續菌血症、黴菌或高抗藥菌、人工瓣脫離。')
S('n08', 5, 'IE 合併大範圍腦梗塞且有出血，需換瓣。手術時機？', ['延後約 4 週', '不延後', '延後 6 個月', '永不手術', '先放 IABP 再手術'], 0,
  ['**正確**。', '錯。無出血的缺血性中風才不延後。', '錯。', '錯。', '錯。'], '考點：黴菌性動脈瘤破裂 → 先處理動脈瘤。')
B.case('c01', 4, '題組：拔牙後的發燒', '58 歲男性，已知 MVP 合併中度 MR，拔牙後 6 週低燒、倦怠、體重減輕。心尖全收縮期雜音比以前大聲；指腹有會痛的紅色結節。',
  [STEP('下一步最重要？', ['抽 3 套血液培養', '立即 vancomycin', '胸部 CT', '腹部超音波', '給 NSAID 退燒觀察'], 0,
        ['**正確**。病情穩定的亞急性 → 先抽培養再給藥。', '錯。', '錯。', '錯。', '錯。'], '指腹會痛的結節 = Osler 結節（免疫現象）。'),
   STEP('培養 3 套都長草綠色鏈球菌（penicillin 敏感），TTE 二尖瓣 8 mm 贅生物。治療？', ['penicillin G 200–300 萬單位 IV q4h 或 ceftriaxone 2 g qd，4 週', 'amoxicillin 口服 1 週', 'vancomycin + gentamicin + rifampin', 'ampicillin + gentamicin 6 週', 'cefazolin 2 週'], 0,
        ['**正確**。', '錯。需靜脈、殺菌、長療程。', '錯。葡萄球菌人工瓣用。', '錯。腸球菌用。', '錯。'], '療程從血液培養轉陰那天開始算。',
        reveal='符合 Duke：2 主要（典型菌 ≥ 2 套 + 贅生物）→ 確定 IE。'),
   STEP('治療第 7 天仍發燒，新出現 PR 延長。下一步？', ['TEE 找瓣周膿瘍，會診心臟外科', '換成 vancomycin 繼續觀察', '加 aspirin 預防栓塞', '停抗生素看看', '加抗凝'], 0,
        ['**正確**。瓣周感染是手術適應症。', '錯。', '錯。抗凝或 aspirin 不能預防栓塞。', '錯。', '錯。'], '適當抗生素 7 天仍發燒 → 找瓣周膿瘍、脾腎膿瘍、栓塞。')])
F = B.flash
F('f01', 1, 'IE 致病菌依情境？', '整體最常見 **S. aureus**｜社區原生瓣 **VGS**｜**早期 PVE → CoNS**、S. aureus｜**PWID → 三尖瓣 S. aureus**｜腸胃道 **S. bovis → 大腸鏡**｜泌尿道腸球菌。')
F('f02', 3, 'Duke 主要條件？', '**典型菌 ≥ 2 套**（VGS、S. bovis、HACEK、社區 S. aureus、社區腸球菌無原發灶）；**超音波贅生物、膿瘍、人工瓣新脫離**；Coxiella 單套或 IgG > 1:800。')
F('f03', 3, 'Duke 確定 IE 的組合？', '**2 主要**｜**1 主要 + 3 次要**｜**5 次要**。可能：1 主要 + 1 次要，或 3 次要。')
F('f04', 4, '各菌 IE 的抗生素？', 'VGS：penicillin G q4h 或 ceftriaxone 4 週｜腸球菌：ampicillin + gentamicin／ceftriaxone 4–6 週｜MSSA：nafcillin／cefazolin ≥ 6 週｜MRSA：vancomycin／daptomycin｜HACEK：ceftriaxone 4 週。')
F('f05', 5, 'IE 緊急手術（< 24 小時）？', '瓣膜功能異常 + **肺水腫或休克**｜急性 AR + 二尖瓣提早關閉｜Valsalva 竇膿瘍破入右心｜破入心包膜。')
F('f06', 7, 'IE 預防處方？', '**amoxicillin 2 g PO，處置前 1 小時**；過敏：cephalexin、azithromycin／clarithromycin、doxycycline；腸胃道、泌尿生殖道處置不需。')
fc(5, ['**正確**。主要條件：血液培養典型菌（含 HACEK）＋影像證據（贅生物、膿瘍、新的瓣膜逆流）。', '錯。發燒、Janeway lesion、Osler node 都是次要條件。', '錯。Janeway（血管現象）、Osler（免疫現象）是次要條件。', '錯。'],
   '考點：Duke 主要條件 = 血液培養 + 影像；次要 = 危險因子、發燒、血管現象、免疫現象、不典型微生物證據。',
   stem='診斷感染性心內膜炎所使用之 Duke criteria 中，下列何者屬於 major criteria？①兩套 blood culture 培養出典型引起感染性心內膜炎的細菌，其中包括 HACEK group 的細菌 ②心臟超音波檢查見到心臟瓣膜上有 oscillating mass ③體溫超過 38°C ④出現 Janeway lesion 或 Osler’s node',
   options=['僅①②', '僅③④', '僅①②④', '①②③④'], answer=0)
B.save()
