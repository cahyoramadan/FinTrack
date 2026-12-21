import csv
from datetime import date, timedelta
from decimal import Decimal
from io import StringIO


def summarize(rows, granularity):
    totals = {}
    for row in rows:
        day = date.fromisoformat(row['transaction_date'])
        if granularity == 'weekly':
            day -= timedelta(days=day.weekday())
        elif granularity == 'monthly':
            day = day.replace(day=1)
        elif granularity == 'yearly':
            day = day.replace(month=1, day=1)
        bucket = totals.setdefault(day, {'income': Decimal(0), 'expense': Decimal(0)})
        bucket[row['type']] += Decimal(str(row['amount']))
    return [(day.isoformat(), values['income'], values['expense'],
             values['income'] - values['expense']) for day, values in sorted(totals.items())]


def report_csv(headers, rows):
    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(headers)
    writer.writerows(rows)
    return output.getvalue().encode('utf-8-sig')
