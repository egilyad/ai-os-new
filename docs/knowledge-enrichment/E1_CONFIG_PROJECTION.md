# E1 offline config projection

Pilot-only helper: `scripts/kgd_pilot/config_projection.py`.

Accepts a manually supplied JSON object representing the embedding config
section. This is not a runtime accessor or a complete manifest. It does not
read OS settings, resolve keys, call providers or inspect the running app.
Do not pass a full settings dump or export credentials to a file.

Run from the repository root:

```sh
python -m scripts.kgd_pilot.config_projection embedding-config.json
python -m unittest discover -s scripts/kgd_pilot/tests
```

Example input (synthetic):

```json
{"enabled":true,"provider":"example","model":"example","dimensions":768}
```

Output contains only boolean/unknown status and no source strings. Dimensions
must be a positive integer (not a boolean). Missing or invalid enabled is
unknown. Presence is not validation of a provider or model. Extra input
fields are ignored, never copied to output; this does not make it safe to
store secrets in the input file.

Live verification, zero-cost verification and E1 acceptance remain false.
The helper cannot establish actual role routing, fallback safety, model
availability or pricing. No production integration is included. P1–P7 remain
subject to the E1 preflight and acceptance criteria. E2 remains NO-GO.
