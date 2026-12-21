import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qlib import Builder, STEP

B = Builder('rheum-vasculitis')
fc = B.fc
W = '錯。'
fc(1, ['**正確**。GPA。', W, W, W], '考點：ANCA。')
B.parsed[2]['ok'] = True
fc(2, [W, W, '**正確**。cANCA。', W], '考點：ANCA 相關血管炎。',
   stem='下列何種血管炎患者的血清會出現 antineutrophil cytoplasmic antibodies（ANCA）？')
fc(3, [W, '**正確**。', '錯。anti-GBM。', W], '考點：cANCA。')
fc(4, ['可能。', '**最不可能（本題答案）**。pauci-immune、不消耗補體。', '可能。', '可能。'], '考點：低補體腎炎。')
fc(5, ['錯。> 50 歲。', '錯。女性較多。', '**正確**。', '錯。約 40–50%。'], '考點：GCA。')
fc(6, ['錯。大血管炎。', '**正確**。', '錯。> 50 歲。', '錯。反應佳。'], '考點：顳動脈炎。')
fc(7, [W, W, '**正確**。', W], '考點：GCA 與 PMR。')
B.parsed[8]['ok'] = True
fc(8, [W, W, '**正確**。', W], '考點：HCV 冷凝球蛋白血症。',
   stem='32 歲 C 型肝炎病人，最近數星期兩下肢皮膚出現許多有壓痛的小紅疹（可觸摸紫斑），四肢麻木疼痛，輕度蛋白尿。下列哪一項檢查陽性最具診斷價值？')
fc(10, ['**正確**。懷疑 EGPA。', W, W, W], '考點：氣喘＋嗜酸性球＋紫斑。')
fc(11, [W, W, '**正確**。', W], '考點：EGPA 氣喘。')
fc(12, ['**正確**。', W, W, W], '考點：EGPA。')
fc(13, [W, '**正確**。上呼吸道＋肺結節。', W, W], '考點：GPA。')
B.parsed[14]['ok'] = True
fc(14, ['**正確**。PR3-ANCA。', '錯。', W, '錯。GPA 多為 c-ANCA／PR3。'], '考點：GPA。',
   options=['血中可測到 anti-proteinase-3 抗體', '黑人較白人常見', '腎切片 > 50% 組織可見肉芽組織', 'ANCA 多為 p-ANCA（MPO）'])
fc(15, ['**正確**。', '錯。常侵犯眼睛。', '錯。男性較嚴重。', W], '考點：Behçet。')
fc(16, ['**正確**。', '錯。AS。', '錯。乾燥症。', '錯。TB。'], '考點：pathergy test。')

S = B.single
S('n01', 3, '（改寫自 FC 103 年）兒童上呼吸道感染後下肢可觸摸紫斑、腹痛、關節痛與血尿。最可能？', ['IgA 血管炎（Henoch-Schönlein purpura）', 'Takayasu 動脈炎', 'EGPA', '巨細胞動脈炎', 'GPA'], 0,
  ['**正確**。IgA 沉積。', '錯。', '錯。', '錯。', '錯。'], '考點：IgA 血管炎。')
S('i01', 4, '下圖慢性鼻竇炎、咳血病人的胸部 CT，最可能？', ['GPA', 'EGPA', 'Takayasu', 'PAN', 'Behçet'], 0,
  ['**正確**。多發開洞結節。', '錯。', '錯。', '錯。', '錯。'], '考點：GPA。', img='h375-3.png')
S('i02', 5, '下圖口腔與陰囊潰瘍，最可能？', ['Behçet 症候群', '梅毒', 'SLE', '乾燥症', '反應性關節炎'], 0,
  ['**正確**。', '錯。', '錯。', '錯。', '錯。'], '考點：Behçet。', img='h376-1.png')

F = B.flash
F('f01', 1, 'ANCA？', 'GPA c-ANCA/PR3；MPA、EGPA 多 p-ANCA/MPO；pauci-immune 補體正常。')
F('f02', 2, 'GCA？', '> 50 歲女性、PMR、類固醇反應佳、tocilizumab。')
F('f03', 4, 'GPA vs EGPA？', 'GPA：鼻竇、肺結節開洞、腎炎；EGPA：氣喘、嗜酸性球、ANCA。')
F('f04', 5, 'Behçet？', '反覆口腔、生殖器潰瘍、葡萄膜炎、結節性紅斑、pathergy；HLA-B51；男性較重。')
B.save(allow_skip=(9,))
