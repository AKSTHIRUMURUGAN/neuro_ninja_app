import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import {
  realmEngine,
  type LandBuildingPlacement,
  type LandResponse,
} from '@/services/shinobi-realm/realm-engine';

const NEW_REALM_BUILDINGS = [
  { definitionId: 'academy', name: 'Dojo Academy', cost: '70 Stone · 160c' },
  { definitionId: 'library', name: 'Knowledge Library', cost: '60 Stone · 140c' },
  { definitionId: 'garden', name: 'Vitality Garden', cost: '55 Stone · 120c' },
  { definitionId: 'barracks', name: 'Ninja Barracks', cost: '65 Stone · 150c' },
  { definitionId: 'shrine', name: 'Spirit Shrine', cost: '90 Stone · 200c' },
];

const BUILDING_COLORS: Record<string, string> = {
  tenshu: '#F59E0B',
  forge: '#EF4444',
  springs: '#06B6D4',
  gates: '#6366F1',
  vault: '#10B981',
  academy: '#3B82F6',
  library: '#8B5CF6',
  garden: '#22C55E',
  barracks: '#F97316',
  shrine: '#EC4899',
};

export default function PersonalLandScreen() {
  const params = useLocalSearchParams<{ landId?: string }>();
  const targetLandId = params.landId || 'land_me';
  const [loading, setLoading] = useState(true);
  const [landData, setLandData] = useState<LandResponse | null>(null);
  const [buildings, setBuildings] = useState<LandBuildingPlacement[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadLand = useCallback(async () => {
    try {
      const data = await realmEngine.getLand(targetLandId);
      setLandData(data);
      setBuildings(data.buildings);
    } finally {
      setLoading(false);
    }
  }, [targetLandId]);

  useEffect(() => {
    void loadLand();
  }, [loadLand]);

  const selectedBuilding = buildings.find((b) => b.buildingInstanceId === selectedId) ?? null;

  const moveSelected = (dx: number, dy: number) => {
    if (!selectedBuilding || !landData) return;
    const nextX = Math.max(
      0,
      Math.min(landData.land.gridCols - selectedBuilding.width, selectedBuilding.gridX + dx)
    );
    const nextY = Math.max(
      0,
      Math.min(landData.land.gridRows - selectedBuilding.height, selectedBuilding.gridY + dy)
    );
    setBuildings((prev) =>
      prev.map((b) =>
        b.buildingInstanceId === selectedBuilding.buildingInstanceId
          ? { ...b, gridX: nextX, gridY: nextY }
          : b
      )
    );
  };

  const rotateSelected = () => {
    if (!selectedBuilding) return;
    const nextRot = (((selectedBuilding.rotation ?? 0) + 90) % 360) as 0 | 90 | 180 | 270;
    setBuildings((prev) =>
      prev.map((b) =>
        b.buildingInstanceId === selectedBuilding.buildingInstanceId
          ? { ...b, rotation: nextRot }
          : b
      )
    );
  };

  const handlePlaceNew = async (definitionId: string) => {
    if (!landData) return;
    const res = await realmEngine.placeBuilding(landData.land.landId, definitionId);
    if (!res.ok) {
      Alert.alert('Construct Building', res.error || 'Could not construct building');
      return;
    }
    Alert.alert('Constructed!', 'New Realm building placed in your village.');
    await loadLand();
  };

  const handleSaveLayout = async () => {
    if (!landData) return;
    setSaving(true);
    try {
      const res = await realmEngine.saveLandLayout(
        landData.land.landId,
        landData.land.layoutVersion,
        buildings.map((b) => ({
          buildingInstanceId: b.buildingInstanceId,
          definitionId: b.definitionId,
          gridX: b.gridX,
          gridY: b.gridY,
          rotation: b.rotation,
        }))
      );
      if (!res.ok) {
        Alert.alert('Layout Error', res.error || 'Failed to save layout');
        return;
      }
      setEditMode(false);
      await loadLand();
    } finally {
      setSaving(false);
    }
  };

  const handleUpgrade = async (buildingInstanceId: string) => {
    const res = await realmEngine.upgradeBuilding(buildingInstanceId);
    if (!res.ok) {
      Alert.alert('Upgrade', res.error || 'Could not upgrade building');
      return;
    }
    Alert.alert('Upgraded!', `Building reached Level ${res.data?.newLevel}`);
    await loadLand();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color="#F8FAFC" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>
              {landData?.land.isOwner === false ? 'FRIEND VILLAGE (READ-ONLY)' : 'PERSONAL VILLAGE'}
            </Text>
            <Text style={styles.title}>Shinobi Land ({landData?.land.biome ?? 'bamboo_valley'})</Text>
          </View>
          {landData?.land.isOwner !== false ? (
            <Pressable
              onPress={() => (editMode ? void handleSaveLayout() : setEditMode(true))}
              style={[styles.editBtn, editMode && { backgroundColor: '#10B981' }]}
              disabled={saving}
            >
              <Text style={styles.editBtnText}>
                {saving ? 'Saving...' : editMode ? 'Save' : 'Edit'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator color="#10B981" style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* 2D Isometric-style Tile Grid */}
            <View style={styles.gridFrame}>
              {Array.from({ length: 12 }).map((_, y) => (
                <View key={y} style={styles.gridRow}>
                  {Array.from({ length: 12 }).map((__, x) => {
                    const occupant = buildings.find(
                      (b) =>
                        x >= b.gridX &&
                        x < b.gridX + b.width &&
                        y >= b.gridY &&
                        y < b.gridY + b.height
                    );
                    const isSelected = occupant?.buildingInstanceId === selectedId;
                    const color = occupant
                      ? BUILDING_COLORS[occupant.definitionId] ?? '#38BDF8'
                      : '#131C2E';
                    return (
                      <Pressable
                        key={`${x}-${y}`}
                        onPress={() => occupant && setSelectedId(occupant.buildingInstanceId)}
                        style={[
                          styles.cell,
                          { backgroundColor: occupant ? `${color}44` : '#0F172A' },
                          occupant && { borderColor: color },
                          isSelected && { borderWidth: 2, borderColor: '#F8FAFC' },
                        ]}
                      >
                        {occupant && occupant.gridX === x && occupant.gridY === y ? (
                          <Text style={styles.cellText}>L{occupant.level}</Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>

            {editMode && selectedBuilding ? (
              <View style={styles.controlsCard}>
                <Text style={styles.ctrlTitle}>
                  Moving: {selectedBuilding.name} ({selectedBuilding.gridX}, {selectedBuilding.gridY})
                </Text>
                <View style={styles.dpad}>
                  <Pressable style={styles.dpadBtn} onPress={() => moveSelected(-1, 0)}>
                    <Text style={styles.dpadText}>←</Text>
                  </Pressable>
                  <Pressable style={styles.dpadBtn} onPress={() => moveSelected(0, -1)}>
                    <Text style={styles.dpadText}>↑</Text>
                  </Pressable>
                  <Pressable style={styles.dpadBtn} onPress={() => moveSelected(0, 1)}>
                    <Text style={styles.dpadText}>↓</Text>
                  </Pressable>
                  <Pressable style={styles.dpadBtn} onPress={() => moveSelected(1, 0)}>
                    <Text style={styles.dpadText}>→</Text>
                  </Pressable>
                  <Pressable style={[styles.dpadBtn, { backgroundColor: '#312E81' }]} onPress={rotateSelected}>
                    <Text style={styles.dpadText}>↻ {selectedBuilding.rotation}°</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={styles.list}>
              {buildings.map((b) => (
                <Pressable
                  key={b.buildingInstanceId}
                  onPress={() => setSelectedId(b.buildingInstanceId)}
                  style={[
                    styles.bldCard,
                    selectedId === b.buildingInstanceId && { borderColor: '#38BDF8' },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bldName}>{b.name}</Text>
                    <Text style={styles.bldSub}>
                      Level {b.level} · Grid ({b.gridX}, {b.gridY})
                    </Text>
                  </View>
                  {landData?.land.isOwner !== false ? (
                    <Pressable
                      onPress={() => void handleUpgrade(b.buildingInstanceId)}
                      style={styles.upgBtn}
                    >
                      <Text style={styles.upgBtnText}>Upgrade</Text>
                    </Pressable>
                  ) : null}
                </Pressable>
              ))}
            </View>

            {landData?.land.isOwner !== false ? (
              <View style={styles.list}>
                <Text style={styles.ctrlTitle}>Construct New Realm Buildings</Text>
                {NEW_REALM_BUILDINGS.filter(
                  (nb) => !buildings.some((b) => b.definitionId === nb.definitionId)
                ).map((nb) => (
                  <View key={nb.definitionId} style={styles.bldCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.bldName}>{nb.name}</Text>
                      <Text style={styles.bldSub}>{nb.cost}</Text>
                    </View>
                    <Pressable
                      onPress={() => void handlePlaceNew(nb.definitionId)}
                      style={[styles.upgBtn, { backgroundColor: '#10B981' }]}
                    >
                      <Text style={styles.upgBtnText}>Build</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090D16' },
  container: { padding: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#131A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { color: '#10B981', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
  editBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#1E293B',
  },
  editBtnText: { color: '#F8FAFC', fontWeight: '700', fontSize: 13 },
  gridFrame: {
    backgroundColor: '#0B1120',
    padding: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 2,
  },
  gridRow: { flexDirection: 'row', gap: 2 },
  cell: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: { color: '#F8FAFC', fontSize: 9, fontWeight: '800' },
  controlsCard: {
    backgroundColor: '#111827',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  ctrlTitle: { color: '#E2E8F0', fontSize: 13, fontWeight: '700' },
  dpad: { flexDirection: 'row', gap: 8 },
  dpadBtn: {
    flex: 1,
    backgroundColor: '#1E293B',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  dpadText: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  list: { gap: 10 },
  bldCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  bldName: { color: '#F8FAFC', fontSize: 15, fontWeight: '700' },
  bldSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  upgBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#2563EB',
  },
  upgBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
