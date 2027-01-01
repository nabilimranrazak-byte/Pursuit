import os, tempfile, time, unittest
from unittest.mock import patch
from backend import agent, main, providers, store
from fastapi.testclient import TestClient


class ReviewAgent(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for p in [
            patch.dict(os.environ, {"PURSUIT_HOME": folder.name}),
            patch.object(store, "PG", None),
        ]:
            p.start()
            self.addCleanup(p.stop)
        self.api = TestClient(main.app, headers={"X-Pursuit": "local"})
        with store.db() as s:
            s["profile"].update(
                role="Software Engineer, Data Analyst",
                salary=3500,
                city="Kuala Lumpur, Selangor",
                min=50,
                resume="Python\nSQL\nDegree",
                name="Test",
                limit=1,
            )
            for i in range(12):
                j = providers.vacancy(
                    "Data Analyst",
                    str(i),
                    "Petaling Jaya",
                    "Python SQL full-time",
                    "Manual",
                )
                j.update(id=str(i), pay=5000, high=5000, minutes=15, work="Hybrid")
                s["jobs"].append(j)
            rows = s["jobs"]
            rows[2].update(pay=0, high=0, partial=True)
            rows[3].update(expires=1)
            rows[4].update(vote=-1)
            rows[5].update(stage=3)
            rows[6].update(title="Senior Data Analyst")
            rows[7].update(city="Penang")
            rows[8].update(pay=3000, high=3200)
            rows[9].update(body="SQL. Pay a fee.")
            rows[10].update(board="failed")
            rows[11].update(title="Chef")
            s["health"] = {"failed": {"error": "timeout"}}

    def command(self, action):
        r = self.api.post("/api/agent", json={"action": action})
        self.assertEqual(r.status_code, 200)
        return r.json()["agent"]

    def test_review(self):
        with patch.object(providers, "deliver") as send:
            a = self.command("start")
            self.assertEqual({i["id"] for i in a["items"]}, {"0", "1", "2"})
            self.assertEqual(sum("draft" in i for i in a["items"]), 1)
            self.assertFalse(any("draft" in i for i in a["items"] if i["id"] == "2"))
            self.assertEqual(self.command("rank")["history"][0]["drafts"], 0)
            s = store.snapshot()
            self.assertEqual(s["jobs"][0]["stage"], 0)
            self.assertTrue(s["profile"]["paused"])
            self.assertEqual(self.api.post("/api/send", json={}).status_code, 409)
            self.command("pause")
            self.assertFalse(agent.run("Workspace", True))
            send.assert_not_called()

    def test_adaptive_bilingual_shortlist_and_opt_out(self):
        with store.db() as state:
            target = dict(
                state["jobs"][0], title="Penganalisis Data", id="target", time=10
            )
            other = dict(target, title="Software Engineer", id="other", time=11)
            prior = dict(target, title="Data Analyst", id="applied", stage=3)
            risky = dict(target, id="risk", body="Python SQL. Bayaran pendahuluan.")
            senior = dict(target, id="senior", title="Penganalisis Data Kanan")
            state["jobs"] = [target, other, prior, risky, senior]
        self.assertEqual(
            [j["id"] for j in self.command("start")["items"]], ["target", "other"]
        )
        result = self.api.post("/api/change", json={"adaptive": False})
        self.assertIs(result.json()["adaptive"], False)
        self.assertEqual(
            [j["id"] for j in self.command("rank")["items"]], ["other", "target"]
        )
        self.assertEqual(
            self.api.post("/api/change", json={"adaptive": "yes"}).status_code, 409
        )
        self.assertEqual(store.snapshot()["jobs"][2]["stage"], 3)

    def test_pending_and_verification(self):
        with store.db() as s:
            s["agent"] = {"enabled": True}
            agent.changed(s)
        with patch.object(
            agent, "rules", return_value=[{"id": "0", "draft": "Invented"}]
        ):
            self.assertTrue(agent.run("Workspace"))
            self.assertFalse(agent.run("Workspace"))
            self.assertNotIn("draft", store.snapshot()["agent"]["items"][0])

    def test_pause_during_ranking(self):
        with store.db() as s:
            s["agent"] = {"enabled": True}

        def pause(**kw):
            self.command("pause")
            return []

        with patch.object(agent, "rules", side_effect=pause):
            self.assertFalse(agent.run("Scan", True))
        self.assertNotIn("history", store.snapshot()["agent"])
