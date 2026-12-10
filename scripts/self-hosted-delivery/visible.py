"""Public content fingerprint shared by the natural publisher and its worker."""
import hashlib
import json
import re


def acknowledged_upstream(ack, upstream, baseline):
    """Use a rechecked fingerprint for this one already acknowledged package."""
    if baseline is None or baseline["id"] != ack["id"]:
        return upstream
    digest = baseline.get("visibleDigest")
    if (baseline.get("bundleHash") != ack["bundleHash"]
            or baseline.get("oldVisibleDigest") != upstream["content"]["visibleDigest"]
            or not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest)):
        raise ValueError("VISIBLE_BASELINE_MISMATCH")
    return {**upstream, "content": {**upstream["content"], "visibleDigest": digest}}


def trophy_digest(query):
    privileges = json.loads(query("""
        SELECT json_build_array(
            has_function_privilege('nb_website_reader', 'nb_game_trophies_api.read_game_sets(text,text,text)', 'execute'),
            has_function_privilege('nb_website_reader', 'nb_game_trophies_api.replace_psn_snapshot(timestamptz,jsonb)', 'execute'),
            has_table_privilege('nb_website_reader', 'nb_game_trophies.psn_sets', 'SELECT'),
            has_function_privilege('nb_website_reader', 'nb_game_trophies_api.read_steam_game_sets(text,text,text)', 'execute'),
            has_function_privilege('nb_website_reader', 'nb_game_trophies_api.apply_steam_achievement_batch(timestamptz,jsonb)', 'execute'),
            has_table_privilege('nb_website_reader', 'nb_game_trophies.steam_sets', 'SELECT'),
            has_table_privilege('nb_website_reader', 'nb_game_trophies.steam_achievements', 'SELECT')
        )
    """))
    if privileges != [True, False, False, True, False, False, False]:
        raise ValueError("TROPHY_ACCESS_CHANGED")
    return query("""
        SELECT md5(coalesce(string_agg(md5(jsonb_build_array(
            r.id,
            nb_game_trophies_api.read_game_sets(r.id, r.item->>'slug', 'published'),
            nb_game_trophies_api.read_steam_game_sets(r.id, r.item->>'slug', 'published')
        )::text), '' ORDER BY r.id COLLATE "C"), ''))
        FROM nb_v2.records r
        WHERE r.run_id = (SELECT run_id FROM nb_publication.state)
          AND r.kind = 'game'
          AND nb_v2.record_eligible(r.run_id, r.id)
    """)


def visible(scope, trophies):
    data = dict(version=scope["version"], pages=scope["recordHash"], media=scope["mediaHash"],
                social=scope["social"], denied=scope["denied"], trophies=trophies)
    return hashlib.sha256(json.dumps(data, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
