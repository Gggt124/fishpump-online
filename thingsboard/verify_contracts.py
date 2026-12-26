"""Live ThingsBoard CE 4.3.1 & fp-notify contract verification (backlog Phase 3-6).

    python thingsboard/verify_contracts.py --user tenant@example.com --customer-user cust@example.com --notify-url http://192.168.1.51/notify
"""
import argparse
import json
import os
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from mqtt_mini import MqttClient, MqttError
import tb_setup
from tb_api import TbApi, TbError, add_common_args, connect_from_args, utf8_stdout

DEVICE_NAME = "fishpump-contract-test"
TOPIC_TELEMETRY = "v1/devices/me/telemetry"


def http_json(method, url, headers=None, body=None, timeout=10):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    hdrs = dict(headers or {})
    if data is not None:
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw) if raw else None
        except ValueError:
            parsed = raw
        return e.code, parsed


def main():
    utf8_stdout()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_common_args(ap)
    ap.add_argument("--customer-user", default=os.environ.get("TB_CUSTOMER_USER"),
                    help="CUSTOMER_USER email (or env TB_CUSTOMER_USER)")
    ap.add_argument("--notify-url", default="", help="Base URL for fp-notify (e.g. http://192.168.1.51/notify)")
    ap.add_argument("--mqtt-port", type=int, default=1883, help="MQTT port (default %(default)s)")
    ap.add_argument("--keep", action="store_true", help="Keep ephemeral test device after run")
    args = ap.parse_args()

    api = connect_from_args(args, ap)
    host = urllib.parse.urlparse(args.url).hostname
    results = []

    def record(status, name, detail=""):
        results.append((status, name, detail))
        print("%-4s  %-48s %s" % (status, name, detail))

    device = None
    customer_id = None
    created_temp_customer = False
    try:
        profile = api.find_by_name(tb_setup.P_PROFILES, tb_setup.PROFILE_NAME)
        if not profile:
            print("ERROR: profile %r missing; run tb_setup.py first" % tb_setup.PROFILE_NAME, file=sys.stderr)
            return 1

        # Clean old test device if left behind
        old = api.get("/api/tenant/devices", {"deviceName": DEVICE_NAME}, ok404=True)
        if old:
            api.delete("/api/device/%s" % old["id"]["id"])
        device = api.post("/api/device", {
            "name": DEVICE_NAME,
            "type": tb_setup.PROFILE_NAME,
            "deviceProfileId": profile["id"],
        })
        did = device["id"]["id"]
        cred = api.get("/api/device/%s/credentials" % did)
        mqtt_token = cred["credentialsId"]

        customer = api.find_by_name(tb_setup.P_CUSTOMERS, tb_setup.CUSTOMER_TITLE, key="title")
        if customer is None:
            customer = api.post(tb_setup.P_CUSTOMER, {"title": tb_setup.CUSTOMER_TITLE})
            created_temp_customer = True
        customer_id = customer["id"]["id"]
        api.post("/api/customer/%s/device/%s" % (customer_id, did))

        # C1: POST /api/alarm preserving acknowledged/cleared when updating details.shop_ack
        created_alarm = api.post("/api/alarm", {
            "originator": {"id": did, "entityType": "DEVICE"},
            "type": "contract_test_alarm",
            "severity": "WARNING",
            "status": "ACTIVE_UNACK",
            "details": {"msg": "initial"},
        })
        updated_alarm = api.post("/api/alarm", {
            "id": created_alarm["id"],
            "tenantId": created_alarm.get("tenantId"),
            "customerId": created_alarm.get("customerId"),
            "originator": created_alarm["originator"],
            "type": created_alarm["type"],
            "severity": created_alarm["severity"],
            "status": created_alarm["status"],
            "acknowledged": False,
            "cleared": False,
            "startTs": created_alarm["startTs"],
            "endTs": created_alarm["endTs"],
            "details": {"msg": "initial", "shop_ack": {"by": "verify_contracts", "at": int(time.time() * 1000)}},
        })
        c1_ok = (
            updated_alarm.get("details", {}).get("shop_ack", {}).get("by") == "verify_contracts"
            and updated_alarm.get("acknowledged") is False
            and updated_alarm.get("cleared") is False
        )
        record("PASS" if c1_ok else "FAIL", "C1 POST /api/alarm updates details.shop_ack only",
               "ack=%s cleared=%s" % (updated_alarm.get("acknowledged"), updated_alarm.get("cleared")))
        api.delete("/api/alarm/%s" % created_alarm["id"]["id"])

        # C2: TENANT_ADMIN writes Customer SERVER_SCOPE shop_info & Device SERVER_SCOPE tech
        tb_setup._write_server_attrs(api, {"id": customer_id, "entityType": "CUSTOMER"}, {
            "shop_info": {"name": "Contract Shop", "phone": "0800000000"}
        })
        tb_setup._write_server_attrs(api, {"id": did, "entityType": "DEVICE"}, {
            "tech": {"notes": "verify_contracts"}
        })
        cust_attrs = tb_setup._server_attrs(api, {"id": customer_id, "entityType": "CUSTOMER"}, ["shop_info"])
        dev_attrs = tb_setup._server_attrs(api, {"id": did, "entityType": "DEVICE"}, ["tech"])
        record(
            "PASS" if cust_attrs.get("shop_info") and dev_attrs.get("tech") else "FAIL",
            "C2 TENANT_ADMIN writes shop_info & tech",
            "ok",
        )

        # C3: CUSTOMER_USER checks (phone, shop_info read, rule_meta write)
        if args.customer_user:
            cpw = os.environ.get("TB_CUSTOMER_PASSWORD") or ""
            capi = TbApi(args.url, args.customer_user, cpw)
            capi.login()
            me = capi.get("/api/auth/user")
            me_cid = (me.get("customerId") or {}).get("id")
            if me_cid and me_cid != customer_id:
                api.post("/api/customer/%s/device/%s" % (me_cid, did))
                customer_id = me_cid
                tb_setup._write_server_attrs(api, {"id": customer_id, "entityType": "CUSTOMER"}, {
                    "shop_info": {"name": "Contract Shop", "phone": "0800000000"}
                })

            # Read shop_info as CUSTOMER_USER
            c_shop = tb_setup._server_attrs(capi, {"id": customer_id, "entityType": "CUSTOMER"}, ["shop_info"])
            record("PASS" if c_shop.get("shop_info") else "FAIL",
                   "C3a CUSTOMER_USER reads Customer shop_info", str(c_shop.get("shop_info")))

            # POST /api/user phone update
            old_phone = me.get("phone")
            try:
                upd_me = capi.post("/api/user", {**me, "phone": "+66812345678"})
                ok_phone = upd_me.get("phone") == "+66812345678"
                capi.post("/api/user", {**upd_me, "phone": old_phone or ""})
                record("PASS" if ok_phone else "FAIL", "C3b CUSTOMER_USER POST /api/user phone", str(upd_me.get("phone")))
            except TbError as e:
                record("FAIL", "C3b CUSTOMER_USER POST /api/user phone", str(e)[:100])

            # SERVER_SCOPE rule_meta write by CUSTOMER_USER
            try:
                tb_setup._write_server_attrs(capi, {"id": did, "entityType": "DEVICE"}, {
                    "rule_meta": {"1": {"note": "customer rule note"}}
                })
                rm = tb_setup._server_attrs(capi, {"id": did, "entityType": "DEVICE"}, ["rule_meta"])
                record("PASS" if rm.get("rule_meta") else "FAIL",
                       "C3c CUSTOMER_USER SERVER_SCOPE rule_meta", str(rm.get("rule_meta")))
            except TbError as e:
                record("FAIL", "C3c CUSTOMER_USER SERVER_SCOPE rule_meta", str(e)[:100])
        else:
            record("SKIP", "C3 CUSTOMER_USER checks", "pass --customer-user + TB_CUSTOMER_PASSWORD")

        # C4: PUT /api/user/settings preserves fishpump.onboarded_at
        orig_settings = api.get("/api/user/settings", ok404=True) or {}
        try:
            api.request("PUT", "/api/user/settings", {
                **orig_settings,
                "fishpump": {**(orig_settings.get("fishpump") or {}), "onboarded_at": 1700000000000},
            })
            loaded = api.get("/api/user/settings") or {}
            ob = (loaded.get("fishpump") or {}).get("onboarded_at")
            record("PASS" if ob == 1700000000000 else "FAIL",
                   "C4 /api/user/settings preserves onboarded_at", str(ob))
        finally:
            api.request("PUT", "/api/user/settings", orig_settings)

        # C5: Audit logs query
        aud = api.get("/api/audit/logs/entity/DEVICE/%s" % did, {"pageSize": 20, "page": 0}, ok404=True)
        c5_ok = isinstance(aud, dict) and isinstance(aud.get("data"), list)
        record("PASS" if c5_ok else "FAIL", "C5 /api/audit/logs/entity/DEVICE/{id}",
               "count=%d" % len((aud or {}).get("data", [])))

        # C6: End-to-end rule chain alarm -> fp-notify webhook (+ ALARM_ACK check)
        if args.notify_url:
            base_notify = args.notify_url.rstrip("/")
            st, h0 = http_json("GET", base_notify + "/health")
            if st != 200 or not isinstance(h0, dict):
                record("FAIL", "C6a fp-notify /health", "HTTP %s" % st)
            else:
                record("PASS", "C6a fp-notify /health", json.dumps(h0))
                dry0 = int(h0.get("dryRunCount", 0))
                ev0 = h0.get("eventsReceived") or {}

                st_me, me_notify = http_json("GET", base_notify + "/me/notify", headers={
                    "Authorization": "Bearer " + api.token,
                })
                record("PASS" if st_me == 200 else "FAIL", "C6b fp-notify /me/notify JWT auth", "HTTP %s" % st_me)

                st_ppl, ppl = http_json("GET", base_notify + "/ponds/%s/people" % did, headers={
                    "Authorization": "Bearer " + api.token,
                })
                ppl_ok = (
                    st_ppl == 200
                    and isinstance(ppl, list)
                    and len(ppl) >= 1
                    and all("email" not in p and "phone" not in p for p in ppl)
                )
                record("PASS" if ppl_ok else "FAIL", "C6f fp-notify /ponds/{id}/people",
                       "count=%s roles=%s" % (len(ppl) if isinstance(ppl, list) else st_ppl,
                                              [p.get("role") for p in ppl] if isinstance(ppl, list) else []))

                boot_id = secrets.randbelow(100000) + 1
                mc = MqttClient(host, args.mqtt_port, client_id=DEVICE_NAME, username=mqtt_token)
                mc.connect()
                mc.publish(TOPIC_TELEMETRY, json.dumps({
                    "alarm_event": {
                        "boot_id": boot_id,
                        "seq": 1,
                        "rule_id": 1,
                        "severity": "critical",
                        "type": "raised",
                        "title": "Contract Test Pump Stop",
                        "value": "0 A",
                    }
                }))
                time.sleep(0.2)
                mc.disconnect()

                alarm_obj = None
                deadline = time.time() + 10.0
                while time.time() < deadline:
                    res = api.get("/api/alarm/DEVICE/%s" % did, {"pageSize": 20, "page": 0}, ok404=True) or {}
                    hits = [a for a in res.get("data", []) if a.get("type") == "rule_1"]
                    if hits:
                        alarm_obj = hits[0]
                        break
                    time.sleep(0.4)

                if alarm_obj:
                    time.sleep(1.5)
                    _, h1 = http_json("GET", base_notify + "/health")
                    dry1 = int((h1 or {}).get("dryRunCount", 0))
                    ev1 = (h1 or {}).get("eventsReceived") or {}
                    created_ok = dry1 > dry0 and int(ev1.get("created", 0)) > int(ev0.get("created", 0))
                    record("PASS" if created_ok else "FAIL",
                           "C6c MQTT alarm -> rule chain -> fp-notify",
                           "created %d -> %d, dryRun %d -> %d" % (
                               int(ev0.get("created", 0)), int(ev1.get("created", 0)), dry0, dry1))

                    # Acknowledge alarm & verify CE 4.3.1 alarm/info + audit log ALARM_ACK fields (used by fp-notify syncPendingAcks)
                    aid = alarm_obj["id"]["id"]
                    api.post("/api/alarm/%s/ack" % aid)
                    info = api.get("/api/alarm/info/%s" % aid)
                    ack_hit = None
                    ack_deadline = time.time() + 4.0
                    while time.time() < ack_deadline:
                        aud_ack = api.get("/api/audit/logs/entity/DEVICE/%s" % did, {"pageSize": 20, "page": 0}) or {}
                        ack_hit = next(
                            (
                                row for row in aud_ack.get("data", [])
                                if row.get("actionType") == "ALARM_ACK"
                                and ((row.get("actionData") or {}).get("entity") or {}).get("id", {}).get("id") == aid
                            ),
                            None,
                        )
                        if ack_hit and ack_hit.get("userName"):
                            break
                        time.sleep(0.3)
                    acked_ok = bool(info.get("acknowledged")) and bool(ack_hit and ack_hit.get("userName"))
                    record("PASS" if acked_ok else "FAIL",
                           "C6d REST /ack exposes alarm/info + ALARM_ACK audit",
                           "ack=%s actor=%s" % (info.get("acknowledged"), (ack_hit or {}).get("userName")))

                    # Clear alarm
                    mc = MqttClient(host, args.mqtt_port, client_id=DEVICE_NAME, username=mqtt_token)
                    mc.connect()
                    mc.publish(TOPIC_TELEMETRY, json.dumps({
                        "alarm_event": {
                            "boot_id": boot_id,
                            "seq": 2,
                            "rule_id": 1,
                            "severity": "critical",
                            "type": "cleared",
                        }
                    }))
                    time.sleep(0.2)
                    mc.disconnect()
                    time.sleep(1.5)
                    _, h3 = http_json("GET", base_notify + "/health")
                    ev3 = (h3 or {}).get("eventsReceived") or {}
                    cleared_ok = int(ev3.get("cleared", 0)) > int(ev1.get("cleared", 0))
                    record("PASS" if cleared_ok else "FAIL",
                           "C6e cleared -> rule chain -> fp-notify",
                           "cleared %d -> %d" % (int(ev1.get("cleared", 0)), int(ev3.get("cleared", 0))))
                    api.delete("/api/alarm/%s" % alarm_obj["id"]["id"])
                else:
                    record("FAIL", "C6c MQTT alarm -> rule chain -> fp-notify", "no rule_1 alarm created")
        else:
            record("SKIP", "C6 fp-notify webhook checks", "pass --notify-url")
    except (TbError, MqttError, OSError) as e:
        print("ERROR: %s" % e, file=sys.stderr)
        return 1
    finally:
        if not args.keep and device is not None:
            api.request("DELETE", "/api/device/%s" % device["id"]["id"], ok404=True)
        if not args.keep and created_temp_customer and customer_id:
            api.request("DELETE", "/api/customer/%s" % customer_id, ok404=True)

    fails = sum(1 for st, _, _ in results if st == "FAIL")
    print("\nSummary: %d pass, %d fail, %d skip" % (
        sum(1 for st, _, _ in results if st == "PASS"),
        fails,
        sum(1 for st, _, _ in results if st == "SKIP"),
    ))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
