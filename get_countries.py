import pandas as pd
import sys

sys.stdout.reconfigure(encoding='utf-8')
csv_path = r"學5.日間學制本國學生出國進修交流人數-以「系(所)」統計.csv"
df = pd.read_csv(csv_path, encoding='utf-8', low_memory=False)
countries = df['進修交流國家(地區)別'].unique()
print(list(countries))
