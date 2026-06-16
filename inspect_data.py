import pandas as pd
import sys

sys.stdout.reconfigure(encoding='utf-8')
csv_path = r"學5.日間學制本國學生出國進修交流人數-以「系(所)」統計.csv"
df = pd.read_csv(csv_path, encoding='utf-8', low_memory=False)

print("Record count by School Year and Semester:")
print(df.groupby(['學年度', '學期']).size())

print("\nLet's see if we have non-numeric values in numeric columns:")
cols_to_check = [
    '本國學生出國進修交流至少1學期(修讀學分)以上人數小計',
    '本國學生出國進修交流至少1學期(修讀學分)以上人數男',
    '本國學生出國進修交流至少1學期(修讀學分)以上人數女',
    '本國學生出國進修交流未滿1學期(修讀學分)人數小計',
    '本國學生出國進修交流未滿1學期(修讀學分)人數男',
    '本國學生出國進修交流未滿1學期(修讀學分)人數女'
]
for col in cols_to_check:
    non_numeric = pd.to_numeric(df[col], errors='coerce').isna().sum()
    print(f"{col}: {non_numeric} non-numeric values out of {len(df)}")
