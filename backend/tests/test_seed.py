from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.models import Base, BenchmarkDefect, Project, Requirement
from app.seed import seed_demo


def make_session() -> Session:
    engine = create_engine("sqlite://", future=True)
    Base.metadata.create_all(engine)
    return Session(engine, expire_on_commit=False)


def test_seed_is_idempotent() -> None:
    with make_session() as db:
        first = seed_demo(db, base_url="http://localhost/demo/")
        second = seed_demo(db, base_url="http://localhost/demo/")

        assert first.id == second.id
        assert db.query(Project).count() == 1
        assert db.query(Requirement).count() == 6
        assert {r.key for r in second.requirements} == {f"REQ-00{i}" for i in range(1, 7)}


def test_seed_records_ambiguity_instead_of_inventing_behaviour() -> None:
    with make_session() as db:
        project = seed_demo(db)
        ambiguous = [r for r in project.requirements if r.ambiguity_flags]

        assert len(ambiguous) >= 2
        assert any("lockout" in flag.lower() for r in ambiguous for flag in r.ambiguity_flags)


def test_seed_loads_five_benchmark_defects() -> None:
    with make_session() as db:
        project = seed_demo(db)
        defects = db.query(BenchmarkDefect).filter_by(project_id=project.id).all()

        assert len(defects) == 5
        assert {d.feature for d in defects} == {"auth", "cart", "checkout", "orders", "search"}
