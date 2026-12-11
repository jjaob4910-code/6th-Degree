"""Graph helpers shared by validate and puzzle steps."""
from collections import defaultdict, deque


def adjacency(links):
    adj = defaultdict(set)
    for l in links:
        adj[l["a"]].add(l["b"])
        adj[l["b"]].add(l["a"])
    return adj


def bfs(adj, start):
    """Return (dist, count) where count is the number of shortest paths."""
    dist = {start: 0}
    count = {start: 1}
    q = deque([start])
    while q:
        u = q.popleft()
        for v in adj[u]:
            if v not in dist:
                dist[v] = dist[u] + 1
                count[v] = count[u]
                q.append(v)
            elif dist[v] == dist[u] + 1:
                count[v] += count[u]
    return dist, count


def shortest_path(adj, start, target):
    prev = {start: None}
    q = deque([start])
    while q:
        u = q.popleft()
        if u == target:
            break
        for v in sorted(adj[u]):
            if v not in prev:
                prev[v] = u
                q.append(v)
    if target not in prev:
        return None
    path, cur = [], target
    while cur is not None:
        path.append(cur)
        cur = prev[cur]
    return path[::-1]


def components(adj, nodes):
    seen, comps = set(), []
    for n in nodes:
        if n in seen:
            continue
        comp, q = [], deque([n])
        seen.add(n)
        while q:
            u = q.popleft()
            comp.append(u)
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    q.append(v)
        comps.append(comp)
    return comps
