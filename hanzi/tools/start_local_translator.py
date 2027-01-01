"""Start the optional LibreTranslate service without verbose Argos text logging."""
import logging
import sys
from argostranslate import utils  # Import before configuring the specific logger.
from libretranslate.main import main

# Argos Translate 1.12 logs sentences and hypotheses at INFO by default.
# Do not leave those in a user's translation console. Keep service startup/errors.
logging.getLogger(utils.__name__).disabled = True
sys.argv = [sys.argv[0], "--host", "127.0.0.1", "--port", "5000", "--load-only", "en,zh"]
main()
