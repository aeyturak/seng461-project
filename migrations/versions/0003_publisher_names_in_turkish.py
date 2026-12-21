"""Write the names of the RSS publishers with Turkish letters"""
from alembic import op
import sqlalchemy as sa

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None

# Old name in the sources table -> the name in RSS_SOURCES of app/services/fetcher.py
NAMES = {
    "Anadolu Ajansi": "Anadolu Ajansı",
    "Hurriyet": "Hürriyet",
    "Haberturk": "Habertürk",
    "Sozcu": "Sözcü",
    "CNN Turk": "CNN Türk",
    "BBC Turkce": "BBC Türkçe",
    "Euronews Turkce": "Euronews Türkçe",
    "DW Turkce": "DW Türkçe",
    "Dunya": "Dünya",
    "NTV Saglik": "NTV Sağlık",
    "Evrim Agaci": "Evrim Ağacı",
    "DonanimHaber": "DonanımHaber",
}


def rename(old, new):
    names = {"old": old, "new": new}
    # NewsData.io may have stored the new name already: then the articles move to that row.
    op.execute(sa.text(
        "UPDATE articles SET source_id = (SELECT id FROM sources WHERE name = :new) "
        "WHERE source_id = (SELECT id FROM sources WHERE name = :old) "
        "AND EXISTS (SELECT 1 FROM sources WHERE name = :new)").bindparams(**names))
    op.execute(sa.text(
        "DELETE FROM sources WHERE name = :old AND EXISTS (SELECT 1 FROM sources WHERE name = :new)"
    ).bindparams(**names))
    op.execute(sa.text("UPDATE sources SET name = :new WHERE name = :old").bindparams(**names))
    # import_news.py writes the photo credit as "Fotoğraf: <publisher>".
    op.execute(sa.text("UPDATE news_events SET image_credit = :new WHERE image_credit = :old").bindparams(
        old="Fotoğraf: " + old, new="Fotoğraf: " + new))


def upgrade():
    for old, new in NAMES.items():
        rename(old, new)


def downgrade():
    for old, new in NAMES.items():
        rename(new, old)
