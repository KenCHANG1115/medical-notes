import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('antibiotics-infection-control')
fc = B.fc
fc(1, ['正確。', '正確。', '**最不適當（本題答案）**。Macrolide 抑制蛋白質合成。', '正確。'], '考點：FQ → DNA gyrase。')
fc(2, ['錯。第一代打不到沙門氏菌。', '錯。所有頭孢都打不到腸球菌。', '**正確**。第三代能進中樞。', '錯。打不到 Listeria。'], '考點：頭孢世代。')
fc(3, ['可以。', '可以。', '**較不適合（本題答案）**。Ertapenem 打不到綠膿桿菌。', '可以。'], '考點：ertapenem 也打不到 Acinetobacter。')
fc(4, ['可以。', '可以。', '可以。', '**不宜（本題答案）**。MRSA 對 oxacillin 抗藥。'], '考點：肺炎不用 daptomycin。')
fc(5, ['**正確**。', '錯。', '錯。', '錯。carbapenem 不會被 ESBL 分解。'], '考點：ESBL 分解第一到四代頭孢與 aztreonam。')
fc(6, ['錯。', '錯。ESBL 會分解。', '**正確**。', '錯。不適合當主力。'], '考點：ESBL 菌血症 → IV carbapenem。')
fc(7, ['錯。', '錯。', '**正確**。', '錯。'], '考點：打綠膿桿菌的頭孢——ceftazidime、cefepime。',
   options=['cefazolin（第一代）', 'cefuroxime（第二代）', 'ceftazidime（第三代）', 'ceftriaxone（第三代）'])
fc(8, ['錯。殺菌型。', '**正確**。', '錯。腎臟排除，要調劑量。', '錯。ciprofloxacin 打綠膿桿菌。'], '考點：FQ 副作用 QTc、肌腱、主動脈瘤。')
fc(9, ['可減少。', '可減少。', '可減少。', '**最不適當（本題答案）**。對腦膜炎雙球菌效果有限。'], '考點：TMP-SMX 預防。')
fc(10, ['**正確**。想 Legionella：腹瀉、低血鈉、痰白血球多但看不到細菌。', '錯。', '錯。', '錯。'], '考點：Legionella → FQ 或 macrolide。')
fc(11, ['錯。', '**正確**。', '錯。', '錯。'], '考點：所有頭孢都打不到 Listeria。')
fc(12, ['錯。', '錯。', '**正確**。能進中樞。', '錯。不易進中樞。'], '考點：克雷伯氏菌侵襲症候群。',
   options=['cefazolin（第一代）', 'cefuroxime（第二代）', 'ceftriaxone（第三代）', 'aminoglycosides'])
fc(13, ['錯。', '錯。', '錯。抗藥性普遍。', '**正確**。'], '考點：病情嚴重時首選 carbapenem。')
fc(14, ['相對安全。', '相對安全。', '相對安全。', '**應避免（本題答案）**。'], '考點：懷孕也避免 FQ、chloramphenicol。')
fc(16, ['正確。', '正確。', '正確。', '**錯誤（本題答案）**。劑量不足也會促進抗藥。'], '考點：有培養結果就降階。')
fc(17, ['正確。', '正確。', '正確。', '**錯誤（本題答案）**。復發約 15–30%。'], '考點：口服 fidaxomicin 或 vancomycin。')
fc(18, ['錯。', '**正確**。', '錯。', '錯。'], '考點：不要常規每兩週更換中心靜脈導管。')
fc(19, ['**正確**。', '錯。', '錯。', '錯。'], '考點：置入處皮膚細菌沿導管外側進入。')
fc(20, ['**正確**。', '錯。', '錯。', '錯。'], '考點：洗手五時機。')
fc(22, ['錯。', '**正確**。', '錯。', '錯。'], '考點：③ 錯在「預期才洗」。')

S = B.single
S('n01', 8, '（改寫自 FC 111 年）下列哪兩種情境不適合單獨使用酒精性乾洗手液？', ['手部明顯髒汙、照護 C. difficile 患者後', '置放導尿管前、照護 COVID-19 前', '接觸病人前、接觸病人後', '只碰床欄、準備藥物前', '戴手套前、脫手套後'], 0,
  ['**正確**。用肥皂和水。', '錯。', '錯。', '錯。', '錯。'], '考點：芽孢不怕酒精。')
S('n02', 6, '（改寫自 FC 106 年）抗生素招牌副作用配對，何者錯誤？', ['Linezolid — 皮疹', 'Vancomycin — 紅人症候群', 'Gentamicin — 腎毒性', 'Clindamycin — 腹瀉', 'FQ — 肌腱斷裂'], 0,
  ['**錯誤（本題答案）**。招牌是骨髓抑制。', '正確。', '正確。', '正確。', '正確。'], '考點：TMP-SMX 過敏與高血鉀。')
S('n03', 2, 'β-lactam 嚴重過敏的病人需要打革蘭氏陰性（含綠膿桿菌），可考慮？', ['Aztreonam', 'Ceftazidime', 'Cefazolin', 'Ampicillin', 'Ertapenem'], 0,
  ['**正確**。但與 ceftazidime 有交叉過敏。', '錯。', '錯。', '錯。', '錯。'], '考點：monobactam 只打革蘭氏陰性。')
S('n04', 4, 'Aminoglycoside 對厭氧菌無效的原因？', ['無法進入厭氧環境的菌體', '被 β-lactamase 分解', '只作用細胞壁', '只在酸性環境作用', '厭氧菌沒有核糖體'], 0,
  ['**正確**。', '錯。', '錯。', '錯。', '錯。'], '考點：腎毒性多可逆、耳毒性可能不可逆。')
S('n05', 4, '長期使用 linezolid 合併 SSRI，要注意？', ['血清素症候群；另外有骨髓抑制', '紅人症候群', '腎毒性', '高血鉀', '肌腱斷裂'], 0,
  ['**正確**。', '錯。vancomycin。', '錯。', '錯。TMP-SMX。', '錯。FQ。'], '考點：linezolid 治 MRSA、VRE。')

B.case('c01', 5, '題組：老年細菌性腦膜炎', '70 歲男性發燒、頸部僵硬、意識混亂，腦脊髓液嗜中性球為主、葡萄糖低。',
  [STEP('經驗性治療要蓋哪個特殊菌？', ['Listeria（≥ 55 歲）', '綠膿桿菌', 'C. difficile', 'Nocardia', 'MRSA 為唯一考量'], 0,
        ['**正確**。', '錯。', '錯。', '錯。', '錯。'], '3 個月以下、55 歲以上、細胞免疫缺損。'),
   STEP('因此要加？', ['Ampicillin', 'Cefazolin', 'Ertapenem', 'Metronidazole', 'Aztreonam'], 0,
        ['**正確**。頭孢打不到。', '錯。', '錯。', '錯。', '錯。'], 'Listeria 首選 ampicillin。'),
   STEP('配合的頭孢？', ['Ceftriaxone（能進中樞）', 'Cefazolin', 'Cefuroxime', 'Cephalexin 口服', '不需頭孢'], 0,
        ['**正確**。', '錯。', '錯。', '錯。', '錯。'], '第三代能進中樞。')])

F = B.flash
F('f01', 1, '抗生素作用機轉？', '**細胞壁**：β-lactam、vanco；**蛋白質**：macrolide、tetracycline、AG、clindamycin、linezolid；**DNA**：FQ；**葉酸**：SMX、TMP。')
F('f02', 2, '頭孢重點？', '**第三代 ceftriaxone 進中樞**；**頭孢都打不到 Listeria、腸球菌**；打綠膿：**ceftazidime、cefepime**；第五代 ceftaroline 打 MRSA。')
F('f03', 3, '抗藥菌？', '**MRSA**：vanco、teico、linezolid；**ESBL**：分解頭孢與 aztreonam → **carbapenem**；**ertapenem 打不到綠膿、Acinetobacter**。')
F('f04', 6, '懷孕避免？', '**tetracycline、FQ**、chloramphenicol；相對安全：penicillin、頭孢、azithro、clindamycin。')
F('f05', 8, '手部衛生？', '**五時機**：接觸病人前、無菌操作前、體液風險後、接觸病人後、接觸環境後；**髒汙或 C. diff → 肥皂水**；CVC bundle 不常規換管。')
B.save(allow_skip=(15, 21))
