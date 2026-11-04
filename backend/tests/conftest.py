from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  (registers tables)
from app.core.config import settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app

# Smallest valid-looking files for the upload tests (the server checks the first bytes)
PDF_BYTES = b"%PDF-1.4\n%RASA test document\n"
PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
NOT_A_REAL_FILE = b"MZ\x90\x00 this is an executable, not a document"


@pytest.fixture(autouse=True)
def no_startup_migrations(monkeypatch):
    """The tests use their own throwaway database; the app must not migrate the real rasa_erp.db when it starts."""
    monkeypatch.setattr(settings, "migrate_on_startup", False)


@pytest.fixture(autouse=True)
def fixed_today(monkeypatch):
    """Pretend it is 1 April 2026, so the 1 May 2026 contracts used in the tests are still in the future.
    Tests about the start date arriving change it again with monkeypatch."""
    monkeypatch.setattr("app.services.deployment.today", lambda: date(2026, 4, 1))


# The contract tests dispatch many contracts on the same day, and every dispatch needs a truck and a driver that are
# not already out: a pool of them is made for those test files, and `next_trips()` hands out the next free ones.
FLEET_POOL = 60
FLEET_MODULES = ("tests.test_contracts", "tests.test_stock", "tests.test_trips", "tests.test_invoices", "tests.test_waivers")
_next_in_pool = {"n": 0}


def next_trips(count=1):
    first = _next_in_pool["n"]
    _next_in_pool["n"] += count
    assert _next_in_pool["n"] <= FLEET_POOL, "the test fleet pool ran out"
    return [{"truckId": first + i + 1, "driverId": first + i + 1} for i in range(count)]


def _seed_fleet(session):
    from app.models.driver import Driver
    from app.models.truck import Truck

    for i in range(1, FLEET_POOL + 1):
        session.add(
            Truck(
                registration_number=f"TN01AA{i:04d}", manufacturer="Tata", model_name="Signa", chassis_number=f"CH{i:06d}",
                year_of_manufacture=2020, truck_type="Tipper", odometer=1000, fuel_capacity=300, tyre_layout="10+1",
            )
        )
        session.add(
            Driver(
                name=f"Driver {i}", phone="9000000000", aadhaar_number="123456789012", date_of_birth=date(1990, 1, 1),
                date_of_joining=date(2020, 1, 1), license_number=f"LIC{i:06d}", address="Coimbatore", bank_name="HDFC",
                branch_name="Main", account_number="1234567890123456", ifsc_code="HDFC0001234", fixed_hire_amount=1000,
            )
        )
    session.commit()


@pytest.fixture()
def client(request, tmp_path, monkeypatch):
    """A client backed by a throwaway in-memory database and upload folder,
    so tests never touch rasa_erp.db or the real uploads."""
    monkeypatch.setattr(settings, "upload_dir", tmp_path / "uploads")

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    _next_in_pool["n"] = 0
    if request.module.__name__ in FLEET_MODULES:
        with TestingSession() as seed:
            _seed_fleet(seed)
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()
