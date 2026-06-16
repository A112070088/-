import pandas as pd
import json
import sys

# Configure stdout to use UTF-8
sys.stdout.reconfigure(encoding='utf-8')

csv_path = r"學5.日間學制本國學生出國進修交流人數-以「系(所)」統計.csv"
df = pd.read_csv(csv_path, encoding='utf-8', low_memory=False)

# Rename raw columns to clean English columns to save file size and memory
df['year'] = df['學年度']
df['semester'] = df['學期']
df['school'] = df['學校名稱']
df['public_private'] = df['設立別']
df['school_type'] = df['學校類別']
df['program'] = df['學制班別(日間)']
df['region'] = df['進修交流國家(地區)區域別']
df['country_zh'] = df['進修交流國家(地區)別']

long_male_col = '本國學生出國進修交流至少1學期(修讀學分)以上人數男'
long_female_col = '本國學生出國進修交流至少1學期(修讀學分)以上人數女'
short_male_col = '本國學生出國進修交流未滿1學期(修讀學分)人數男'
short_female_col = '本國學生出國進修交流未滿1學期(修讀學分)人數女'

df['long_m'] = pd.to_numeric(df[long_male_col], errors='coerce').fillna(0).astype(int)
df['long_f'] = pd.to_numeric(df[long_female_col], errors='coerce').fillna(0).astype(int)
df['short_m'] = pd.to_numeric(df[short_male_col], errors='coerce').fillna(0).astype(int)
df['short_f'] = pd.to_numeric(df[short_female_col], errors='coerce').fillna(0).astype(int)

# Mapping dictionary for Chinese country names to standard TopoJSON English names
country_mapping = {
    '大陸地區': 'China', '德意志聯邦共和國': 'Germany', '立陶宛共和國': 'Lithuania', '越南社會主義共和國': 'Vietnam',
    '荷蘭王國': 'Netherlands', '日本': 'Japan', '加拿大': 'Canada', '西班牙王國': 'Spain', '美國': 'United States of America',
    '新加坡共和國': 'Malaysia', '法國': 'France', '香港': 'China', '澳門': 'China', '澳大利亞': 'Australia',
    '芬蘭共和國': 'Finland', '瑞士聯邦': 'Switzerland', '英國': 'United Kingdom', '摩洛哥王國': 'Morocco',
    '土耳其共和國': 'Turkey', '大韓民國(南韓)': 'South Korea', '比利時王國': 'Belgium', '墨西哥合眾國': 'Mexico',
    '巴拿馬共和國': 'Panama', '智利': 'Chile', '哥倫比亞共和國': 'Colombia', '秘魯共和國': 'Peru', '俄羅斯聯邦': 'Russia',
    '捷克共和國': 'Czechia', '波蘭共和國': 'Poland', '丹麥王國': 'Denmark', '列支敦斯登侯國': 'Liechtenstein', '瑞典王國': 'Sweden',
    '泰國': 'Thailand', '愛爾蘭共和國': 'Ireland', '巴西聯邦共和國': 'Brazil', '以色列': 'Israel', '愛沙尼亞共和國': 'Estonia',
    '挪威王國': 'Norway', '匈牙利共和國': 'Hungary', '義大利共和國': 'Italy', '葡萄牙共和國': 'Portugal', '奧地利共和國': 'Austria',
    '斯洛維尼亞共和國': 'Slovenia', '印度尼西亞共和國': 'Indonesia', '冰島共和國': 'Iceland', '拉脫維亞共和國': 'Latvia', '印度': 'India',
    '馬來西亞': 'Malaysia', '科威特': 'Kuwait', '紐西蘭': 'New Zealand', '沙烏地阿拉伯王國': 'Saudi Arabia',
    '朝鮮民主主義人民共和國(北韓)': 'North Korea', '斯洛伐克共和國': 'Slovakia', '阿拉伯聯合大公國': 'United Arab Emirates',
    '克羅埃西亞共和國': 'Croatia', '貝里斯': 'Belize', '菲律賓共和國': 'Philippines', '歐盟': 'France', '阿富汗伊斯蘭共和國': 'Afghanistan',
    '教廷': 'Italy', '希臘共和國': 'Greece', '蒙古國': 'Mongolia', '盧森堡大公國': 'Luxembourg', '南非共和國': 'South Africa',
    '帛琉共和國': 'Palau', '汶萊和平之國': 'Brunei', '多米尼克': 'Dominica', '保加利亞共和國': 'Bulgaria',
    '斯里蘭卡民主社會主義共和國': 'Sri Lanka', '羅馬尼亞': 'Romania', '孟加拉人民共和國': 'Bangladesh', '伊朗伊斯蘭共和國': 'Iran',
    '柬埔寨王國': 'Cambodia', '埃及阿拉伯共和國': 'Egypt', '約旦哈什米王國': 'Jordan', '安道爾侯國': 'Andorra',
    '多明尼加共和國': 'Dominican Rep.', '賽普勒斯共和國': 'Cyprus', '白俄羅斯共和國': 'Belarus', '模里西斯共和國': 'Mauritius',
    '緬甸': 'Myanmar', '千里達及托巴哥共和國': 'Trinidad and Tobago', '斐濟群島共和國': 'Fiji', '尼日共和國': 'Niger',
    '聖露西亞': 'Saint Lucia', '阿根廷': 'Argentina', '阿曼王國': 'Oman', '瓜地馬拉共和國': 'Guatemala',
    '烏拉圭共和國': 'Uruguay', '馬爾他共和國': 'Malta', '巴拉圭': 'Paraguay'
}

df['country_en'] = df['country_zh'].map(country_mapping).fillna('Unknown')

# Grouping columns - now including country_en and country_zh
group_cols = ['year', 'semester', 'school', 'public_private', 'school_type', 'program', 'region', 'country_zh', 'country_en']
sum_cols = ['long_m', 'long_f', 'short_m', 'short_f']

# Perform aggregation
agg_df = df.groupby(group_cols)[sum_cols].sum().reset_index()

# Clean strings (trim whitespaces)
for col in ['school', 'public_private', 'school_type', 'program', 'region', 'country_zh', 'country_en']:
    agg_df[col] = agg_df[col].astype(str).str.strip()

print("New aggregated data shape:", agg_df.shape)

# Save aggregated data as JSON and CSV
output_json = r"aggregated_exchange_data.json"
output_csv = r"aggregated_exchange_data.csv"

# Save both formats
agg_df.to_json(output_json, orient='records', force_ascii=False, indent=2)
agg_df.to_csv(output_csv, index=False, encoding='utf-8')

print("Saved new granular aggregated data to JSON and CSV.")
