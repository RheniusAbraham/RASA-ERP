from datetime import date

from tests.conftest import next_trips
from tests.test_contracts import API, contract_payload, dispatch_payload, lines, make_customer, make_material, settle


def planned(client, material, quantity=10, name="Customer"):
    customer = make_customer(client, name)
    contract = client.post(f"{API}/contracts", json=contract_payload(customer["id"], lines((material, quantity)))).json()
    return contract, f"{API}/contracts/{contract['id']}"


def dispatch(client, url, material, quantity=10, trips=None):
    return client.post(f"{url}/dispatch", json=dispatch_payload((material, quantity), trips=trips))


def test_a_dispatch_needs_a_truck_and_a_driver_and_records_them(client):
    sand = make_material(client, owned=100)
    contract, url = planned(client, sand)
    assert contract["trips"] == []

    body = dispatch_payload((sand, 10))
    body["trips"] = []
    assert client.post(f"{url}/dispatch", json=body).status_code == 422  # at least one trip

    done = dispatch(client, url, sand, trips=[{"truckId": 1, "driverId": 2}, {"truckId": 3, "driverId": 4}])
    assert done.status_code == 200, done.text
    trips = done.json()["trips"]
    assert [(t["kind"], t["truckId"], t["driverId"]) for t in trips] == [("Dispatch", 1, 2), ("Dispatch", 3, 4)]
    assert trips[0]["truckRegistration"] == "TN01AA0001" and trips[0]["driverName"] == "Driver 2"
    assert trips[0]["tripDate"] == "2026-04-01"


def test_trips_must_be_real_and_not_repeated(client):
    sand = make_material(client, owned=100)
    _, url = planned(client, sand)
    assert dispatch(client, url, sand, trips=[{"truckId": 1, "driverId": 1}, {"truckId": 1, "driverId": 2}]).status_code == 422  # same truck twice
    assert dispatch(client, url, sand, trips=[{"truckId": 1, "driverId": 1}, {"truckId": 2, "driverId": 1}]).status_code == 422  # same driver twice
    assert dispatch(client, url, sand, trips=[{"truckId": 999, "driverId": 1}]).status_code == 422
    assert dispatch(client, url, sand, trips=[{"truckId": 1, "driverId": 999}]).status_code == 422
    assert client.get(url).json()["status"] == "Estimated" and client.get(url).json()["trips"] == []  # nothing was recorded


def test_a_truck_or_driver_is_busy_for_the_day(client, monkeypatch):
    sand = make_material(client, owned=100)
    _, first = planned(client, sand, name="First site")
    _, second = planned(client, sand, name="Second site")
    assert dispatch(client, first, sand, trips=[{"truckId": 1, "driverId": 1}]).status_code == 200

    same_truck = dispatch(client, second, sand, trips=[{"truckId": 1, "driverId": 2}])
    assert same_truck.status_code == 409 and "TN01AA0001" in same_truck.json()["detail"] and "First site" in same_truck.json()["detail"]
    same_driver = dispatch(client, second, sand, trips=[{"truckId": 2, "driverId": 1}])
    assert same_driver.status_code == 409 and "Driver 1" in same_driver.json()["detail"]
    assert client.get(second).json()["trips"] == []  # a refusal records nothing

    assert dispatch(client, second, sand, trips=[{"truckId": 2, "driverId": 2}]).status_code == 200  # others are free
    # the next day the first truck and driver are free again
    _, third = planned(client, sand, name="Third site")
    monkeypatch.setattr("app.services.deployment.today", lambda: date(2026, 4, 2))
    assert dispatch(client, third, sand, trips=[{"truckId": 1, "driverId": 1}]).status_code == 200


def test_more_materials_and_the_return_are_trips_too(client):
    sand = make_material(client, owned=100)
    _, url = planned(client, sand, quantity=10)
    assert dispatch(client, url, sand, quantity=10, trips=[{"truckId": 1, "driverId": 1}]).status_code == 200

    more = {"materials": [{"materialId": sand["id"], "sources": [{"lotId": None, "quantity": 5}]}]}
    assert client.post(f"{url}/send-more", json={**more, "trips": []}).status_code == 422  # trips are needed
    # the same truck and driver can take another load to the same site the same day
    sent = client.post(f"{url}/send-more", json={**more, "trips": [{"truckId": 1, "driverId": 1}]})
    assert sent.status_code == 200, sent.text
    assert [t["kind"] for t in sent.json()["trips"]] == ["Dispatch", "Send more"]

    client.post(f"{url}/deploy", json={"confirmEarlyStart": True})
    settle(client, url)
    back = {"materials": [{"materialId": sand["id"], "intact": 15, "damaged": 0, "destination": "Back to Yard"}]}
    done = client.post(f"{url}/conclude", json={**back, "returnTrips": [{"truckId": 4, "driverId": 4}]})
    assert done.status_code == 200, done.text
    assert [t["kind"] for t in done.json()["trips"]] == ["Dispatch", "Send more", "Return"]


def test_a_truck_or_driver_with_trips_cannot_be_deleted(client):
    sand = make_material(client, owned=100)
    _, url = planned(client, sand)
    assert dispatch(client, url, sand, trips=[{"truckId": 1, "driverId": 1}]).status_code == 200
    truck = client.delete(f"{API}/trucks/1")
    assert truck.status_code == 409 and "trips" in truck.json()["detail"]
    driver = client.delete(f"{API}/drivers/1")
    assert driver.status_code == 409 and "trips" in driver.json()["detail"]
    assert client.delete(f"{API}/trucks/5").status_code == 204  # one with no trips can go
    assert client.delete(f"{API}/drivers/5").status_code == 204
    assert len(next_trips()) == 1  # the pool helper still works


def test_loading_charges_are_billed_once_on_top_of_the_contract(client):
    from tests.test_contracts import pay

    sand = make_material(client, owned=100)
    _, url = planned(client, sand)
    dispatch(client, url, sand, trips=[{"truckId": 1, "driverId": 1}])  # loading charges of 500, final cost 36000
    client.post(f"{url}/deploy", json={"confirmEarlyStart": True})
    body = client.get(url).json()
    assert body["loadingBilled"] is True
    first = body["billingLines"][0]
    assert (first["key"], first["label"], first["amount"], first["dueNow"]) == ("loading", "Loading/Unloading Charges", 500, 500)
    assert body["totalBilled"] == 36500  # the contract cost plus the loading charges, once

    assert pay(client, url, "loading", 500, paid_on="2026-04-01").status_code == 201
    after = client.get(url).json()
    assert after["billingLines"][0]["status"] == "Paid" and after["totalOutstanding"] == 36000
