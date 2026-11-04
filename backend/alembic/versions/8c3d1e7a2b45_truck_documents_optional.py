"""truck documents optional

Revision ID: 8c3d1e7a2b45
Revises: 57ce32f98d01
Create Date: 2026-11-03 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '8c3d1e7a2b45'
down_revision: Union[str, Sequence[str], None] = '57ce32f98d01'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('truck_documents') as batch:
        batch.alter_column('validity', existing_type=sa.Date(), nullable=True)
        batch.alter_column('expense', existing_type=sa.Numeric(12, 2), nullable=True)


def downgrade() -> None:
    with op.batch_alter_table('truck_documents') as batch:
        batch.alter_column('validity', existing_type=sa.Date(), nullable=False)
        batch.alter_column('expense', existing_type=sa.Numeric(12, 2), nullable=False)
