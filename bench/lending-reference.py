"""Independent circulation policy and journey report. No Forma imports."""
import itertools
import json

rules = {"Books": (5, 21), "Equipment": (1, 3)}


def decide(collection, borrowed, today, overdue, *, revised=False):
    limit, term = rules[collection]
    if revised and collection == "Books":
        limit -= 1
    reason = "approved" if borrowed < limit else "limit"
    if overdue:
        reason = "overdue"
    return {"reason": reason, "due": today + term if reason == "approved" else 0}


journeys = [
    ("last book slot", "Books", 4, False, "approved", 121),
    ("equipment limit", "Equipment", 1, False, "limit", 0),
    ("overdue takes precedence", "Books", 5, True, "overdue", 0),
]
results = []
for name, collection, count, late, reason, due in journeys:
    actual = decide(collection, count, 100, late)
    expected = dict(reason=reason, due=due)
    results.append(dict(name=name, actual=actual, expected=expected, passed=expected == actual))

samples = []
for count, day, late in itertools.product(range(7), (0, 1, 100), (False, True)):
    args = count, day, late
    samples.append(dict(account=dict(borrowed=count, today=day, overdue=late),
                        decisions=[decide("Books", *args), decide("Equipment", *args),
                                   decide("Books", *args, revised=True)]))
print(json.dumps(dict(samples=samples, journeys=dict(
    rules=[dict(collection=name, limit=n, days=d) for name, (n, d) in rules.items()],
    report=dict(results=results, failed=sum(not row["passed"] for row in results))))))
