import csv,json,sys
from collections import Counter
def process(path):
    counts=Counter()
    with open(path,newline='',encoding='utf-8') as f:
        for row in csv.DictReader(f): counts[row['status']]+=1
    return dict(counts)
if __name__=='__main__': print(json.dumps(process(sys.argv[1])))
