# 07 — Growth and Wrapped

## The idea

The reason someone signs up is the moment the product feels like it is already theirs. Wrapped is
that moment. It is also the most shareable thing we have, so growth and Wrapped are the same
chunk.

## The funnel

1. A stranger arrives through a shared Wrapped image or a direct search.
2. They search for something they love and open its detail, no login required.
3. Tapping Add asks them to sign in or create an account.
4. Signup is quick: enter an email, receive a six-digit code, and continue. An import is offered
   right after.
5. The add completes, and they get an immediate, personalised Wrapped built from their entries.

Search and browsing stay open. The only wall is the add action, and it appears exactly when the
person has decided they want to keep something.

## Wrapped rebuilt from the database

The current Wrapped is computed from the static anime file. In the new product it must be computed
from any user's entries, across all media. That means the stats layer reads the database, groups
by kind and genre, and produces the same kinds of panels: time spent, top genres, favourites,
year by year and so on. For books, time becomes pages and titles read.

## Shareability

Keep the "save my Wrapped as an image" feature. Add a clean share card with the product name and a
link back. Sharing is the main acquisition channel, so it must look good on its own.

## Discovery as retention

Once someone has a list, give them a reason to return: recommendations from their own ratings,
"next in this franchise", seasonal picks, and gaps in series they have started. This is where the
existing discovery ideas from the anime site get generalised to all media.

## Execution plan hooks

- Rebuild the stats and Wrapped logic to read from the database and support all media kinds.
- Add the sign-in prompt on the add action and resume the add after login.
- Add the share image and share card with a link back.
- Add a first version of recommendations and seasonal discovery.

## Definition of done

A new user can go from a shared image to a saved account with their own Wrapped in a few minutes,
and the Wrapped image is shareable.

## Open questions

- Is Wrapped seasonal (a real year in review) or always available on demand?
- Which discovery feature ships first: recommendations, franchises or seasonal?
