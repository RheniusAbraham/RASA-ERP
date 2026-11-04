"""staff fields optional

Revision ID: ae5f3a9c4d67
Revises: 9d4e2f8b3c56
Create Date: 2026-11-03 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'ae5f3a9c4d67'
down_revision: Union[str, Sequence[str], None] = '9d4e2f8b3c56'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_COLUMNS = (
    ('staff_id', sa.String(length=50)),
    ('date_of_birth', sa.Date()),
    ('date_of_joining', sa.Date()),
    ('username', sa.String(length=254)),
    ('password_hash', sa.String(length=255)),
)


def upgrade() -> None:
    with op.batch_alter_table('staff') as batch:
        for name, kind in _COLUMNS:
            batch.alter_column(name, existing_type=kind, nullable=True)


def downgrade() -> None:
    with op.batch_alter_table('staff') as batch:
        for name, kind in _COLUMNS:
            batch.alter_column(name, existing_type=kind, nullable=False)
