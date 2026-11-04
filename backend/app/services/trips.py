"""Trucks and drivers sent out for a contract."""

from datetime import date

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.contract import Contract, ContractTrip
from app.models.driver import Driver
from app.models.truck import Truck
from app.schemas.contract import TripIn


def add_trips(db: Session, contract: Contract, kind: str, trips: list[TripIn], day: date) -> None:
    """Records the trips, after checking them. Nothing is added unless every trip is fine.

    Each truck and each driver can only be used once in a request, and a truck or driver already out on a trip
    for another contract on the same day is busy: it can't be in two places in one day.
    """
    if not trips:
        return
    truck_ids = [t.truck_id for t in trips]
    driver_ids = [t.driver_id for t in trips]
    if len(set(truck_ids)) != len(truck_ids):
        raise HTTPException(422, "Each truck can only be listed once.")
    if len(set(driver_ids)) != len(driver_ids):
        raise HTTPException(422, "Each driver can only be listed once.")
    trucks = {t.id: t for t in db.scalars(select(Truck).where(Truck.id.in_(truck_ids)))}
    drivers = {d.id: d for d in db.scalars(select(Driver).where(Driver.id.in_(driver_ids)))}
    for trip in trips:
        if trip.truck_id not in trucks:
            raise HTTPException(422, "Choose a truck from the fleet.")
        if trip.driver_id not in drivers:
            raise HTTPException(422, "Choose a driver from the drivers list.")

    busy = db.scalars(
        select(ContractTrip).where(
            ContractTrip.trip_date == day,
            ContractTrip.contract_id != contract.id,
            (ContractTrip.truck_id.in_(truck_ids)) | (ContractTrip.driver_id.in_(driver_ids)),
        )
    ).all()
    for other in busy:
        site = db.get(Contract, other.contract_id)
        customer = site.customer.name if site is not None else "another contract"
        if other.truck_id in trucks:
            raise HTTPException(409, f"Truck {other.truck_registration} is already on a trip for {customer} on {day.isoformat()}.")
        raise HTTPException(409, f"Driver {other.driver_name} is already on a trip for {customer} on {day.isoformat()}.")

    for trip in trips:
        db.add(
            ContractTrip(
                contract_id=contract.id,
                kind=kind,
                trip_date=day,
                truck_id=trip.truck_id,
                driver_id=trip.driver_id,
                truck_registration=trucks[trip.truck_id].registration_number,
                driver_name=drivers[trip.driver_id].name,
            )
        )
