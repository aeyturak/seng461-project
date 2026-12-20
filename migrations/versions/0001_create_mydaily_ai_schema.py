"""Create MyDaily AI schema"""
from alembic import op
import sqlalchemy as sa

revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('categories',
        sa.Column('slug', sa.String(length=24), nullable=False),
        sa.Column('name', sa.String(length=40), nullable=False),
        sa.PrimaryKeyConstraint('slug')
    )
    categories = sa.table('categories', sa.column('slug', sa.String), sa.column('name', sa.String))
    op.bulk_insert(categories, [
        {'slug': 'gundem', 'name': 'Gündem'},
        {'slug': 'dunya', 'name': 'Dünya'},
        {'slug': 'ekonomi', 'name': 'Ekonomi'},
        {'slug': 'spor', 'name': 'Spor'},
        {'slug': 'saglik', 'name': 'Sağlık'},
        {'slug': 'teknoloji', 'name': 'Teknoloji'},
        {'slug': 'bilim', 'name': 'Bilim'},
        {'slug': 'kultur-sanat', 'name': 'Kültür-Sanat'},
    ])
    op.create_table('sources',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=150), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('name')
    )
    op.create_table('users',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('email', sa.String(length=254), nullable=False),
        sa.Column('password_hash', sa.String(length=180), nullable=False),
        sa.Column('keywords', sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email')
    )
    op.create_table('editions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('local_date', sa.Date(), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('headline', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'local_date', 'version')
    )
    op.create_index(op.f('ix_editions_user_id'), 'editions', ['user_id'], unique=False)
    op.create_table('interests',
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('category', sa.String(length=24), nullable=False),
        sa.ForeignKeyConstraint(['category'], ['categories.slug']),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('user_id', 'category')
    )
    op.create_table('news_events',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('key', sa.String(length=64), nullable=False),
        sa.Column('title', sa.Text(), nullable=False),
        sa.Column('category', sa.String(length=24), nullable=False),
        sa.Column('demo', sa.Boolean(), nullable=False),
        sa.Column('image_url', sa.Text(), nullable=True),
        sa.Column('image_credit', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['category'], ['categories.slug']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('key')
    )
    op.create_table('sessions',
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('token_hash')
    )
    op.create_index(op.f('ix_sessions_expires_at'), 'sessions', ['expires_at'], unique=False)
    op.create_index(op.f('ix_sessions_user_id'), 'sessions', ['user_id'], unique=False)
    op.create_table('articles',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('event_id', sa.Integer(), nullable=False),
        sa.Column('source_id', sa.Integer(), nullable=False),
        sa.Column('title', sa.Text(), nullable=False),
        sa.Column('url', sa.Text(), nullable=False),
        sa.Column('published_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('summary', sa.Text(), nullable=False),
        sa.Column('category', sa.String(length=24), nullable=False),
        sa.Column('importance', sa.Integer(), nullable=False),
        sa.Column('ai_generated', sa.Boolean(), nullable=False),
        sa.CheckConstraint('importance BETWEEN 1 AND 5', name='article_importance'),
        sa.ForeignKeyConstraint(['category'], ['categories.slug']),
        sa.ForeignKeyConstraint(['event_id'], ['news_events.id']),
        sa.ForeignKeyConstraint(['source_id'], ['sources.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('url')
    )
    op.create_index(op.f('ix_articles_event_id'), 'articles', ['event_id'], unique=False)
    op.create_index(op.f('ix_articles_published_at'), 'articles', ['published_at'], unique=False)
    op.create_table('daily_summaries',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('edition_id', sa.Integer(), nullable=False),
        sa.Column('question', sa.Text(), nullable=False),
        sa.Column('answer', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(['edition_id'], ['editions.id']),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_daily_summaries_edition_id'), 'daily_summaries', ['edition_id'], unique=False)
    op.create_table('edition_stories',
        sa.Column('edition_id', sa.Integer(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('event_id', sa.Integer(), nullable=False),
        sa.Column('snapshot', sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(['edition_id'], ['editions.id']),
        sa.ForeignKeyConstraint(['event_id'], ['news_events.id']),
        sa.PrimaryKeyConstraint('edition_id', 'position'),
        sa.UniqueConstraint('edition_id', 'event_id')
    )
    op.create_table('interactions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('article_id', sa.Integer(), nullable=False),
        sa.Column('action', sa.String(length=8), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("action IN ('save', 'hide', 'read', 'like')", name='interaction_action'),
        sa.ForeignKeyConstraint(['article_id'], ['articles.id']),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_interactions_user_id'), 'interactions', ['user_id'], unique=False)
    op.create_table('saved_articles',
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('article_id', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(['article_id'], ['articles.id']),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('user_id', 'article_id')
    )


def downgrade():
    op.drop_table('saved_articles')
    op.drop_index(op.f('ix_interactions_user_id'), table_name='interactions')
    op.drop_table('interactions')
    op.drop_table('edition_stories')
    op.drop_index(op.f('ix_daily_summaries_edition_id'), table_name='daily_summaries')
    op.drop_table('daily_summaries')
    op.drop_index(op.f('ix_articles_published_at'), table_name='articles')
    op.drop_index(op.f('ix_articles_event_id'), table_name='articles')
    op.drop_table('articles')
    op.drop_index(op.f('ix_sessions_user_id'), table_name='sessions')
    op.drop_index(op.f('ix_sessions_expires_at'), table_name='sessions')
    op.drop_table('sessions')
    op.drop_table('news_events')
    op.drop_table('interests')
    op.drop_index(op.f('ix_editions_user_id'), table_name='editions')
    op.drop_table('editions')
    op.drop_table('users')
    op.drop_table('sources')
    op.drop_table('categories')
