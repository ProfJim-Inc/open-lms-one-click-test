FROM debian:12.12-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      samba-ad-dc samba-ad-provision ldap-utils \
    && rm -rf /var/lib/apt/lists/* /etc/samba/smb.conf
COPY provision.py /provision.py
ENTRYPOINT ["python3", "/provision.py"]
