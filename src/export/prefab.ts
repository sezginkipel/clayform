/**
 * Game Engine Ready-to-Play Prefab & Controller Generator (`exportPrefab`).
 *
 * Bridges the last-mile gap between a 3D `.glb` file and a playable game object:
 * - **Godot 4 (`godot`)**: writes `<slug>.glb`, `<slug>.tscn` (`CharacterBody3D` or
 *   `RigidBody3D` scene instancing the GLB + `CapsuleShape3D` / convex colliders),
 *   and `<slug>.gd` (GDScript controller synced to Clayform's `extras.speed` so feet
 *   never slide, with `play_clip` and `attach_to_socket` helpers).
 * - **Unity (`unity`)**: writes `<slug>.glb` (Humanoid/parts rig + `_collider` hulls)
 *   and `<slug>Controller.cs` (clean C# `MonoBehaviour` with `CharacterController`,
 *   `Animator` state driver, and `GetSocket(string name)` helper).
 */

import type { SkeletonNaming } from '../anim/humanoid.js';
import type { Build } from '../core/build.js';
import { exportGlb, type GlbOptions } from './gltf.js';

export type PrefabEngine = 'godot' | 'unity';
export type PrefabKind = 'character' | 'prop' | 'vehicle';

export interface PrefabExportOptions {
	engine: PrefabEngine;
	kind?: PrefabKind;
	slug?: string;
	/** Resource directory inside Godot (`res://...`) for `.tscn` ext_resource paths (default "res://assets/clayform"). */
	godotResDir?: string;
	skeleton?: SkeletonNaming;
	glbOptions?: GlbOptions;
}

export interface PrefabFile {
	filename: string;
	content: Uint8Array | string;
}

export interface PrefabExportResult {
	engine: PrefabEngine;
	kind: PrefabKind;
	slug: string;
	walkSpeed: number;
	sockets: string[];
	clips: string[];
	files: PrefabFile[];
}

function toPascal(s: string): string {
	const cleaned = s
		.replace(/[^a-zA-Z0-9]+/g, ' ')
		.trim()
		.split(/\s+/)
		.filter(Boolean)
		.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
		.join('');
	return cleaned && /^[A-Za-z]/.test(cleaned) ? cleaned : `Clayform${cleaned || 'Actor'}`;
}

export function exportPrefab(build: Build, opts: PrefabExportOptions): PrefabExportResult {
	const scene = build.compiled.scene;
	const clips = (scene.clips ?? []).map((c) => c.id);
	const hasWheel = build.compiled.prims.some((p) => p.role === 'wheel');
	const kind: PrefabKind = opts.kind ?? (hasWheel ? 'vehicle' : clips.length > 0 ? 'character' : 'prop');
	const slug = (opts.slug ?? scene.name)
		.toLowerCase()
		.replace(/[^a-z0-9_]+/g, '_')
		.replace(/^_+|_+$/g, '') || 'clayform_asset';
	const pascal = toPascal(slug);

	const glbRes = exportGlb(build, {
		...(opts.glbOptions ?? {}),
		collision: opts.glbOptions?.collision ?? (kind === 'prop' ? 'parts' : 'hull'),
		naming: opts.engine,
		...(opts.skeleton ? { skeleton: opts.skeleton } : {})
	});

	// Extract authored anti-foot-slide walking speed from exported glTF animation extras if present
	let walkSpeed = 1.6;
	const gltfAnims = (glbRes.json.animations as { name?: string; extras?: { speed?: number } }[] | undefined) ?? [];
	const walkAnim = gltfAnims.find((a) => a.name === 'walk') ?? gltfAnims[0];
	if (walkAnim?.extras?.speed && walkAnim.extras.speed > 0) {
		walkSpeed = walkAnim.extras.speed;
	}

	const sockets = build.compiled.prims
		.filter((p) => p.part.socket)
		.map((p) => `SOCKET_${p.twin ? (p.part.socket!.endsWith('_r') ? p.part.socket!.replace(/_r$/, '_l') : `${p.part.socket}_mirror`) : p.part.socket}`);

	const height = +(build.max[1] - build.min[1]).toFixed(3);
	const radius = +(Math.max(0.15, Math.min(build.max[0] - build.min[0], build.max[2] - build.min[2]) * 0.42)).toFixed(3);

	const files: PrefabFile[] = [{ filename: `${slug}.glb`, content: glbRes.glb }];

	if (opts.engine === 'godot') {
		const resDir = (opts.godotResDir ?? 'res://assets/clayform').replace(/\/$/, '');
		const rootType = kind === 'prop' ? 'RigidBody3D' : 'CharacterBody3D';

		const gdScript =
			kind === 'prop'
				? `extends RigidBody3D
## Auto-generated Clayform prop prefab (${scene.name})

func find_socket(socket_name: String) -> Node3D:
	var full := socket_name if socket_name.begins_with("SOCKET_") else "SOCKET_" + socket_name
	return find_child(full, true, false) as Node3D

func attach_to_socket(socket_name: String, item: Node3D) -> bool:
	var sock := find_socket(socket_name)
	if sock == null:
		return false
	sock.add_child(item)
	item.transform = Transform3D.IDENTITY
	return true
`
				: `extends CharacterBody3D
## Auto-generated Clayform controller (${scene.name})
## WALK_SPEED is calibrated to Clayform's planted gait so feet do not slide.

@export var walk_speed: float = ${walkSpeed.toFixed(3)}
@export var run_multiplier: float = 1.75
@export var jump_velocity: float = 4.6
@export var turn_speed: float = 10.0

@onready var anim: AnimationPlayer = find_child("AnimationPlayer", true, false) as AnimationPlayer
var gravity: float = ProjectSettings.get_setting("physics/3d/default_gravity", 9.8)

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y -= gravity * delta
	elif Input.is_action_just_pressed("ui_accept"):
		velocity.y = jump_velocity
		play_clip("jump")

	var input_dir := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
	var move_dir := Vector3(input_dir.x, 0.0, input_dir.y).normalized()
	var spd := walk_speed * (run_multiplier if Input.is_key_pressed(KEY_SHIFT) else 1.0)

	if move_dir.length_squared() > 0.001:
		velocity.x = move_dir.x * spd
		velocity.z = move_dir.z * spd
		var target_yaw := atan2(move_dir.x, move_dir.z)
		rotation.y = lerp_angle(rotation.y, target_yaw, min(1.0, delta * turn_speed))
		if is_on_floor():
			play_clip("${kind === 'vehicle' ? 'drive' : 'walk'}")
	else:
		velocity.x = move_toward(velocity.x, 0.0, spd)
		velocity.z = move_toward(velocity.z, 0.0, spd)
		if is_on_floor():
			play_clip("idle")

	move_and_slide()

func play_clip(clip_name: String) -> void:
	if anim != null and anim.has_animation(clip_name) and anim.current_animation != clip_name:
		anim.play(clip_name, 0.15)

func attach_to_socket(socket_name: String, item: Node3D) -> bool:
	var full := socket_name if socket_name.begins_with("SOCKET_") else "SOCKET_" + socket_name
	var sock := find_child(full, true, false) as Node3D
	if sock == null:
		return false
	sock.add_child(item)
	item.transform = Transform3D.IDENTITY
	return true
`;

		const tscn = `[gd_scene load_steps=4 format=3]

[ext_resource type="PackedScene" path="${resDir}/${slug}.glb" id="1_model"]
[ext_resource type="Script" path="${resDir}/${slug}.gd" id="2_script"]

[sub_resource type="CapsuleShape3D" id="CapsuleShape3D_1"]
radius = ${radius}
height = ${Math.max(radius * 2 + 0.02, height).toFixed(3)}

[node name="${pascal}" type="${rootType}"]
script = ExtResource("2_script")

[node name="Model" parent="." instance=ExtResource("1_model")]

[node name="CollisionShape3D" type="CollisionShape3D" parent="."]
transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, ${(height * 0.5).toFixed(3)}, 0)
shape = SubResource("CapsuleShape3D_1")
`;

		files.push({ filename: `${slug}.gd`, content: gdScript });
		files.push({ filename: `${slug}.tscn`, content: tscn });
	} else {
		const cs = `using UnityEngine;

/// <summary>
/// Auto-generated Clayform controller for ${scene.name}.
/// WalkSpeed matches Clayform's planted gait (${walkSpeed.toFixed(3)} m/s) to prevent foot sliding.
/// </summary>
[RequireComponent(typeof(CharacterController))]
public class ${pascal}Controller : MonoBehaviour
{
    public float WalkSpeed = ${walkSpeed.toFixed(3)}f;
    public float RunMultiplier = 1.75f;
    public float JumpHeight = 1.2f;
    public float Gravity = -9.81f;

    private CharacterController _controller;
    private Animator _animator;
    private Vector3 _velocity;

    private void Awake()
    {
        _controller = GetComponent<CharacterController>();
        _animator = GetComponentInChildren<Animator>();
    }

    private void Update()
    {
        bool grounded = _controller.isGrounded;
        if (grounded && _velocity.y < 0f) _velocity.y = -2f;

        Vector3 move = new Vector3(Input.GetAxisRaw("Horizontal"), 0f, Input.GetAxisRaw("Vertical")).normalized;
        float speed = WalkSpeed * (Input.GetKey(KeyCode.LeftShift) ? RunMultiplier : 1f);

        if (move.sqrMagnitude > 0.001f)
        {
            _controller.Move(move * (speed * Time.deltaTime));
            transform.forward = Vector3.Slerp(transform.forward, move, Time.deltaTime * 10f);
        }

        if (grounded && Input.GetButtonDown("Jump"))
        {
            _velocity.y = Mathf.Sqrt(JumpHeight * -2f * Gravity);
        }

        _velocity.y += Gravity * Time.deltaTime;
        _controller.Move(_velocity * Time.deltaTime);

        if (_animator != null)
        {
            _animator.SetFloat("Speed", move.magnitude * speed);
            _animator.SetBool("Grounded", grounded);
        }
    }

    public Transform GetSocket(string socketName)
    {
        string target = socketName.StartsWith("SOCKET_") ? socketName : "SOCKET_" + socketName;
        foreach (Transform t in GetComponentsInChildren<Transform>(true))
        {
            if (t.name == target) return t;
        }
        return null;
    }
}
`;
		files.push({ filename: `${pascal}Controller.cs`, content: cs });
	}

	return {
		engine: opts.engine,
		kind,
		slug,
		walkSpeed,
		sockets,
		clips,
		files
	};
}
