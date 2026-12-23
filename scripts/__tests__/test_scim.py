"""Offline checks for the SCIM replay and its failure conditions."""

import json
import unittest
from importlib import import_module
from io import BytesIO
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

scim = import_module("scim-test")


def response(data, status=200):
    body = BytesIO(json.dumps(data).encode())
    body.status = status
    return body


def page(*rows):
    return {
        "schemas": ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
        "totalResults": len(rows),
        "Resources": list(rows),
    }


class ScimTest(unittest.TestCase):
    def test_filter_quotes_data_and_keeps_okta_paging(self):
        path = scim.filtered("/Users", "userName", 'a+"b@example.test', startIndex=1, count=100)
        self.assertEqual(urlsplit(path).path, "/Users")
        self.assertEqual(
            parse_qs(urlsplit(path).query),
            {
                "filter": [r'userName eq "a+\"b@example.test"'],
                "startIndex": ["1"],
                "count": ["100"],
            },
        )

    def test_requires_complete_list_even_for_connection_test(self):
        self.assertEqual(scim.resources(page(), 0), [])
        self.assertEqual(scim.resources(page({"id": "one"}), 1), [{"id": "one"}])
        for bad in [
            page() | {"schemas": []},
            page() | {"totalResults": 1},
            page() | {"Resources": {}},
            page({}),
        ]:
            with self.subTest(bad=bad), self.assertRaises(AssertionError):
                scim.resources(bad, 0)
        with self.assertRaises(AssertionError):
            scim.resources(page({}, {}), 1)

    def test_repeat_requires_one_match_and_never_posts_again(self):
        person = {"userName": "reader@example.test"}
        for result in [page(), page(person, person), page({"id": "a", "userName": "other"})]:
            with (
                patch.object(scim, "urlopen", return_value=response(result)),
                self.assertRaises(AssertionError),
            ):
                scim.provision("test", scim.USERS, person, replay=True)
        with patch.object(
            scim, "urlopen", return_value=response(page(person | {"id": "a"}))
        ) as send:
            self.assertEqual(scim.provision("test", scim.USERS, person, replay=True), "a")
            self.assertEqual(send.call_count, 1)

    def test_create_uses_the_filtered_lookup_and_checks_external_id(self):
        body = {"displayName": "New group", "externalId": "directory-id"}
        created = body | {"id": "group-id"}
        replies = [response(page()), response(created, 201)]
        with patch.object(scim, "urlopen", side_effect=replies) as send:
            group = scim.provision("test", scim.GROUPS, body, False, excludedAttributes="members")
            self.assertEqual(group, "group-id")
            read, write = [call.args[0] for call in send.call_args_list]
            self.assertEqual(
                parse_qs(urlsplit(read.full_url).query),
                {
                    "filter": ['displayName eq "New group"'],
                    "excludedAttributes": ["members"],
                },
            )
            self.assertEqual(write.get_method(), "POST")
            self.assertEqual(json.loads(write.data), body)
        replies = [response(page()), response(created | {"externalId": "other"}, 201)]
        with patch.object(scim, "urlopen", side_effect=replies), self.assertRaises(AssertionError):
            scim.provision("test", scim.GROUPS, body, False)

    def test_401_is_a_real_write_attempt_without_disclosing_bearer_or_body(self):
        for token in [None, "fake-bearer"]:
            error = HTTPError("", 401, "", {}, response({"status": "401"}))
            with patch.object(scim, "urlopen", side_effect=error) as send:
                scim.api(token, scim.USERS, "POST", {"userName": "x@example.test"}, 401)
                request = send.call_args.args[0]
                self.assertEqual(request.get_method(), "POST")
                self.assertEqual(request.get_header("Content-type"), "application/scim+json")
                self.assertEqual(
                    request.get_header("Authorization"), "Bearer " + token if token else None
                )
                self.assertEqual(json.loads(request.data), {"userName": "x@example.test"})
        with patch.object(scim, "urlopen", return_value=response({"token": "fake-bearer"}, 201)):
            with self.assertRaises(AssertionError) as failure:
                scim.api("fake-bearer", scim.USERS, "POST", {}, 401)
            self.assertNotIn("fake-bearer", str(failure.exception))

    def test_identity_requires_synced_name_email_and_id(self):
        user = {"id": "a", "emails": [{"value": "a@example.test"}], "displayName": "Synced"}
        me = {"id": "a", "email": "a@example.test", "displayName": "Synced"}
        scim.require_identity(me, user)
        for key in me:
            with self.subTest(key=key), self.assertRaises(AssertionError):
                scim.require_identity(me | {key: "other"}, user)

    def test_refusal_must_be_deactivation_not_expiry_or_missing_account(self):
        for status, code in [(401, "unauthenticated"), (403, "not_registered"), (403, "forbidden")]:
            error = HTTPError("", status, "", {}, response({"error": {"code": code}}))
            with (
                patch.object(scim, "urlopen", side_effect=error),
                self.assertRaises(AssertionError),
            ):
                scim.require_deactivated("test")

    def test_membership_checks_duplicates_source_and_pagination(self):
        member = {"id": "a", "sources": ["scim"]}
        result = {"items": [member], "nextCursor": None}
        scim.require_members(result, ["a"])
        for change in [
            {"items": []},
            {"items": [member, member]},
            {"nextCursor": "more"},
            {"items": [member | {"sources": ["manual"]}]},
            {"items": [member | {"id": "b"}]},
        ]:
            with self.subTest(change=change), self.assertRaises(AssertionError):
                scim.require_members(result | change, ["a"])

    def test_provider_status_updates_use_distinct_wire_types(self):
        user = {"id": "a", "userName": "a@example.test", "active": True}
        for active in [False, True]:
            updated = user | {"active": active}
            with patch.object(scim, "urlopen", return_value=response(updated)) as send:
                scim.entra_active("test", user, active)
                request = send.call_args.args[0]
                self.assertEqual(request.get_method(), "PATCH")
                self.assertEqual(
                    json.loads(request.data),
                    {
                        "schemas": ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
                        "Operations": [{"op": "Replace", "path": "active", "value": str(active)}],
                    },
                )
            with patch.object(
                scim, "urlopen", side_effect=[response(user), response(updated)]
            ) as send:
                scim.okta_active("test", user, active)
                read, write = [call.args[0] for call in send.call_args_list]
                self.assertEqual((read.get_method(), write.get_method()), ("GET", "PUT"))
                body = json.loads(write.data)
                self.assertIs(body["active"], active)
                self.assertEqual(body["userName"], "a@example.test")
