FROM python:3.12-slim
ENV PYTHONPATH=/opt/viz PYTHONUNBUFFERED=0 PYTHONDONTWRITEBYTECODE=1
COPY viz.py autotrace.py /opt/viz/
COPY run.sh /run.sh
RUN chmod +x /run.sh && useradd -m -u 10001 runner
USER runner
WORKDIR /home/runner
ENTRYPOINT ["/run.sh"]
