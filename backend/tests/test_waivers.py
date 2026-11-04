from datetime import date

from tests.test_contracts import back, deployed_on_its_start, lines_of, pay


def waive(client, url, line, reason="Customer disputes the last bit"):
    return client.post(f"{url}/waivers", json={"line": line, "reason": reason})


def test_a_balance_can_be_waived_once_the_month_is_over(client, monkeypatch):
    _, _, url = deployed_on_its_start(client, monkeypatch)  # loading 500, May 22,320, June 14,400
    assert pay(client, url, "1", 22000).status_code == 201

    # May is still running: its balance can't be written off yet, but the one-off loading charge can
    assert waive(client, url, "1").status_code == 409
    monkeypatch.setattr("app.services.deployment.today", lambda: date(2026, 6, 1))
    done = waive(client, url, "1")
    assert done.status_code == 201, done.text
    body = done.json()
    may = lines_of(body)["1"]
    assert (may["waived"], may["balance"], may["status"]) == (320, 0, "Paid")
    assert body["totalWaived"] == 320
    assert [(w["line"], w["amount"], w["voided"]) for w in body["waivers"]] == [("1", 320, False)]
    assert body["totalOutstanding"] == 500 + 14400  # loading and June are still owed

    # nothing left to waive on that line, and a blank reason is refused
    assert waive(client, url, "1").status_code == 409
    assert waive(client, url, "loading", reason="  ").status_code == 422
    assert waive(client, url, "9").status_code == 422


def test_a_mistaken_waiver_is_voided_not_deleted(client, monkeypatch):
    _, _, url = deployed_on_its_start(client, monkeypatch)
    body = waive(client, url, "loading").json()
    assert lines_of(body)["loading"]["status"] == "Paid"
    waiver_id = body["waivers"][0]["id"]

    assert client.post(f"{url}/waivers/{waiver_id}/void", json={"reason": ""}).status_code == 422
    voided = client.post(f"{url}/waivers/{waiver_id}/void", json={"reason": "Customer agreed to pay"}).json()
    assert lines_of(voided)["loading"]["balance"] == 500 and voided["totalWaived"] == 0
    assert voided["waivers"][0]["voided"] is True and voided["waivers"][0]["voidReason"] == "Customer agreed to pay"
    assert client.post(f"{url}/waivers/{waiver_id}/void", json={"reason": "again"}).status_code == 409


def test_waiving_the_leftovers_lets_the_contract_be_concluded_and_closed(client, monkeypatch):
    _, _, url = deployed_on_its_start(client, monkeypatch)
    monkeypatch.setattr("app.services.deployment.today", lambda: date(2026, 6, 25))
    lines = client.get(f"{url}/conclusion-preview", params={"workEndedOn": "2026-06-20"}).json()["billingLines"]
    for l in lines:
        # everything is paid except 100 on each line, which is written off
        assert pay(client, url, l["key"], l["balance"] - 100, paid_on="2026-05-01").status_code == 201
    assert client.post(f"{url}/conclude", json=back(client, url, workEndedOn="2026-06-20")).status_code == 409
    for l in lines:
        assert waive(client, url, l["key"]).status_code == 201, l["key"]
    done = client.post(f"{url}/conclude", json=back(client, url, workEndedOn="2026-06-20"))
    assert done.status_code == 200, done.text
    closed = client.post(f"{url}/close")
    assert closed.status_code == 200 and closed.json()["totalOutstanding"] == 0
    assert closed.json()["totalWaived"] == 100 * len(lines)

    # a closed contract's waivers are frozen
    waiver_id = closed.json()["waivers"][0]["id"]
    assert client.post(f"{url}/waivers/{waiver_id}/void", json={"reason": "late"}).status_code == 409
    assert waive(client, url, "1").status_code == 409
