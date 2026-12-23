# SeaweedFS S3 file store for one-click platforms. The start script writes the S3 keys from
# S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY, so the platform does not override the entrypoint.
FROM chrislusf/seaweedfs:4.59
COPY --chmod=755 deploy/docker/seaweedfs-start.sh /usr/local/bin/seaweedfs-start.sh
EXPOSE 8333
ENTRYPOINT ["/usr/local/bin/seaweedfs-start.sh"]
