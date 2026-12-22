FROM restic/restic:0.18.0 AS restic
FROM postgres:16-alpine
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY --chmod=755 backup.sh /usr/local/bin/daylist-backup
ENTRYPOINT ["/usr/local/bin/daylist-backup"]
CMD ["schedule"]
