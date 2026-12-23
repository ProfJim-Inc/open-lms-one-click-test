"""Provision the disposable DC using Debian's Samba bindings (also used by samba-tool)."""
import logging
import os
import secrets
import shutil
from pathlib import Path

from samba.auth import system_session
from samba.dsdb import DS_DOMAIN_FUNCTION_2008_R2
from samba.provision import provision

# This LDAP test doesn't use SYSVOL. Avoid requiring privileged filesystem
# capabilities for Windows ACLs. Leave Samba's LDAP strong auth policy intact.
db = provision(
    logging.getLogger("dc"), system_session(),
    serverrole="active directory domain controller",
    realm="EXAMPLE.TEST", domain="EXAMPLE", hostname="dc",
    dns_backend="SAMBA_INTERNAL", dom_for_fun_level=DS_DOMAIN_FUNCTION_2008_R2,
    skip_sysvolacl=True,
    adminpass="Aa1!" + secrets.token_hex(24),
).samdb

# Samba requires a root-owned private key with mode 0600.
tls = Path("/var/lib/samba/private/tls")
tls.mkdir(exist_ok=True)
for name in ("ca.pem", "cert.pem", "key.pem"):
    shutil.copyfile("/certs/" + name, tls / name)
(tls / "key.pem").chmod(0o600)

people = "OU=Class,OU=People"
groups = "OU=Class,OU=Groups"
for ou in ("OU=People", "OU=Groups", people, "OU=Moved,OU=People", groups):
    db.create_ou(f"{ou},{db.domain_dn()}")

# The unprivileged bind account is outside both search bases.
db.newuser("reader", os.environ.pop("LDAP_BIND_CREDENTIAL"), useusernameascn=True)
password = os.environ.pop("LDAP_TEST_PASSWORD")
for username, first in (("alice", "Alice"), ("bob", "Bob"), ("carol", "Carol")):
    db.newuser(
        username, password, userou=people, useusernameascn=True,
        givenname=first, surname="Learner",
        mailaddress=f"{username}@example.test",
        force_password_change_at_next_login_req=username == "carol",
    )
# Neither the login nor the profile names can be inferred from this CN.
db.rename(f"CN=alice,{people},{db.domain_dn()}", f"CN=Student 01,{people},{db.domain_dn()}")
db.disable_account("(sAMAccountName=bob)")
db.newcomputer("workstation", computerou=people)
db.newgroup("learners", groupou=groups)
db.add_remove_group_members("learners", ["alice"])

os.execlp("samba", "samba", "--foreground", "--no-process-group")
