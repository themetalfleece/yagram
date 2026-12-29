"""What the service does on its own."""

from weather.registry import task

# Older readings are dropped as new ones come in.
KEEP_DAYS = 365


@task("fetch-readings")
def fetch_readings():
    """Asks every station for its last hour, every hour, and skips the ones that are down."""


@task("draw-charts")
def draw_charts():
    """Draws the day's charts at night, from the readings that are stored."""
