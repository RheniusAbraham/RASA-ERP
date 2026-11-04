from datetime import date

from tests.test_contracts import API, at, deployed_on_its_start

SNAPSHOT = {
    "customer": {"name": "Acme"},
    "contractNo": "Contract #1",
    "lines": [{"description": "Hire", "amount": 22320}],
    "subtotal": 22320,
    "total": 22320,
}


def save(client, url, key, snapshot=SNAPSHOT):
    return client.put(f"{url}/invoices/{key}", json={"snapshot": snapshot})


def test_the_first_view_creates_a_numbered_invoice_that_keeps_its_number_and_date(client, monkeypatch):
    _, _, url = deployed_on_its_start(client, monkeypatch)
    assert client.get(url).json()["invoices"] == []

    first = save(client, url, "1")
    assert first.status_code == 200, first.text
    made = first.json()["invoices"]
    assert [(i["lineKey"], i["number"], i["invoiceDate"]) for i in made] == [("1", "RC/2026-27/0001", "2026-05-01")]

    # viewing it again on another day changes nothing, but a changed bill refreshes what it shows
    monkeypatch.setattr("app.services.deployment.today", lambda: date(2026, 5, 20))
    again = save(client, url, "1", {**SNAPSHOT, "subtotal": 20000, "total": 20000}).json()["invoices"]
    assert [(i["number"], i["invoiceDate"], i["snapshot"]["total"]) for i in again] == [("RC/2026-27/0001", "2026-05-01", 20000)]


def test_numbers_run_in_order_across_contracts_and_restart_each_financial_year(client, monkeypatch):
    _, _, url = deployed_on_its_start(client, monkeypatch)
    assert save(client, url, "loading").json()["invoices"][0]["number"] == "RC/2026-27/0001"
    both = save(client, url, "2").json()["invoices"]
    assert [i["number"] for i in both] == ["RC/2026-27/0001", "RC/2026-27/0002"]

    monkeypatch.setattr("app.services.deployment.today", lambda: date(2027, 4, 2))
    third = save(client, url, "1").json()["invoices"]
    assert third[-1]["number"] == "RC/2027-28/0001"


def test_there_is_no_invoice_for_something_that_is_not_billed(client, monkeypatch):
    _, _, url = deployed_on_its_start(client, monkeypatch)
    assert save(client, url, "9").status_code == 422
    assert save(client, url, "1", {"lines": []}).status_code == 422
    assert client.put(f"{API}/contracts/9999/invoices/1", json={"snapshot": SNAPSHOT}).status_code == 404
