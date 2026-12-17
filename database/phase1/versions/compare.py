"""Compare supplied SQL paths and report differences from the v2.1 dictionary."""

import json
import sys
from collections import Counter
from pathlib import Path


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def compare_tables(expected, actual):
    for table in sorted(expected.keys() - actual.keys()):
        yield f"missing table {table}"
    for table in sorted(actual.keys() - expected.keys()):
        yield f"extra table {table}"
    for table in sorted(expected.keys() & actual.keys()):
        reference = expected[table]
        observed = actual[table]
        if reference["primaryKey"] != observed["primaryKey"]:
            yield f"primary key {table}: {reference['primaryKey']} != {observed['primaryKey']}"
        reference_columns = reference["columns"]
        observed_columns = observed["columns"]
        for field in sorted(reference_columns.keys() - observed_columns.keys()):
            yield f"missing column {table}.{field}"
        for field in sorted(observed_columns.keys() - reference_columns.keys()):
            yield f"extra column {table}.{field}"
        for field in sorted(reference_columns.keys() & observed_columns.keys()):
            if reference_columns[field] != observed_columns[field]:
                yield f"column {table}.{field}: {reference_columns[field]} != {observed_columns[field]}"


def show(title, differences):
    print(f"{title} ({len(differences)} differences)")
    for difference in differences:
        print(f"  {difference}")


def main():
    fresh, upgrade = map(read, sys.argv[1:3])
    contract = read(Path(__file__).resolve().parent.parent / "contract" / "schema.json")
    for label, metadata in (("fresh v2", fresh), ("upgraded v2", upgrade)):
        tables = metadata["tables"]
        print(f"{label}: {len(tables)} tables, {sum(len(t['columns']) for t in tables.values())} columns")
        differences = list(compare_tables(contract["tables"], tables))
        differences.extend(f"missing view {view}" for view in sorted(set(contract["views"]) - set(metadata["views"])))
        differences.extend(f"extra view {view}" for view in sorted(set(metadata["views"]) - set(contract["views"])))
        signatures = {f["signature"] for f in metadata["functions"]}
        differences.extend(f"missing function {sig}" for sig in contract["functionSignatures"] if sig not in signatures)
        arities = {(f["name"], f["arity"]) for f in metadata["functions"]}
        for name, arity in contract["functionArities"].items():
            if (name, arity) not in arities:
                differences.append(f"missing function {name} with {arity} arguments")
        permissions = {p["code"] for p in metadata["permissions"]}
        differences.extend(
            f"missing permission {permission}"
            for permission in ("voucher.shop", "voucher.platform")
            if permission not in permissions
        )
        show(f"{label} compared with v2.1", differences)

    differences = list(compare_tables(fresh["tables"], upgrade["tables"]))
    for field in ("views", "functions", "constraints", "roles", "permissions", "role_permissions"):
        reference = Counter(json.dumps(item, sort_keys=True) for item in fresh[field])
        observed = Counter(json.dumps(item, sort_keys=True) for item in upgrade[field])
        for item in (reference - observed).elements():
            differences.append(f"fresh-only {field}: {item}")
        for item in (observed - reference).elements():
            differences.append(f"upgrade-only {field}: {item}")
    show("fresh v2 compared with upgraded v2", differences)
    return 1 if differences else 0


if __name__ == "__main__":
    sys.exit(main())
