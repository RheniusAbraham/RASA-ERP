"""staff drop software designation

Revision ID: 9d4e2f8b3c56
Revises: 8c3d1e7a2b45
Create Date: 2026-11-03 15:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '9d4e2f8b3c56'
down_revision: Union[str, Sequence[str], None] = '8c3d1e7a2b45'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('staff') as batch:
        batch.drop_column('software_designation')


def downgrade() -> None:
    with op.batch_alter_table('staff') as batch:
        batch.add_column(sa.Column('software_designation', sa.String(length=100), nullable=False, server_default='Trip Sheet Register'))
