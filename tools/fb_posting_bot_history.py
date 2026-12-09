"""One history row per date: a later posting run for the same day replaces the earlier row."""


def one_row_per_date(history):
    rows = {}
    for h in history:  # file order = run order, so the latest wins
        rows[h["date"]] = h
    return [rows[d] for d in sorted(rows)]
