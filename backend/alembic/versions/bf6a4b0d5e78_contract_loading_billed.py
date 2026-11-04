"""contract loading billed

Revision ID: bf6a4b0d5e78
Revises: ae5f3a9c4d67
Create Date: 2026-11-03 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'bf6a4b0d5e78'
down_revision: Union[str, Sequence[str], None] = 'ae5f3a9c4d67'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # contracts that were already dispatched keep their charges as a note: they are not billed retroactively
    with op.batch_alter_table('contracts') as batch:
        batch.add_column(sa.Column('loading_billed', sa.Boolean(), nullable=False, server_default='0'))


def downgrade() -> None:
    with op.batch_alter_table('contracts') as batch:
        batch.drop_column('loading_billed')
