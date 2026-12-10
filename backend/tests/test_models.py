import pytest
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Base, Project, Requirement, TestCase


@pytest.fixture()
def db() -> Session:
    engine = create_engine("sqlite://", future=True)
    Base.metadata.create_all(engine)
    with Session(engine, expire_on_commit=False) as session:
        yield session


def make_project(db: Session, slug: str = "p1") -> Project:
    project = Project(slug=slug, name="Demo")
    db.add(project)
    db.commit()
    return project


def test_project_requirement_roundtrip(db: Session) -> None:
    project = make_project(db)
    requirement = Requirement(
        project_id=project.id,
        key="REQ-001",
        title="Login",
        acceptance_criteria=["Valid credentials log in"],
        ambiguity_flags=["lockout policy unspecified"],
    )
    db.add(requirement)
    db.commit()
    db.refresh(requirement)

    assert requirement.ambiguity_flags == ["lockout policy unspecified"]
    assert requirement.created_at is not None
    assert project.requirements[0].key == "REQ-001"


def test_test_case_key_unique_per_project(db: Session) -> None:
    project = make_project(db)
    db.add(TestCase(project_id=project.id, key="TC-001", title="a"))
    db.commit()
    db.add(TestCase(project_id=project.id, key="TC-001", title="b"))

    with pytest.raises(IntegrityError):
        db.commit()

    db.rollback()
    other = make_project(db, slug="p2")
    db.add(TestCase(project_id=other.id, key="TC-001", title="c"))
    db.commit()


def test_deleting_project_cascades(db: Session) -> None:
    project = make_project(db)
    db.add(TestCase(project_id=project.id, key="TC-001", title="a"))
    db.commit()

    db.delete(project)
    db.commit()

    assert db.query(TestCase).count() == 0
