import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';

/// Screen: businessLead (Mobile.dc.html `is.businessLead` bottom-sheet
/// form) — POST /business/leads. Field set is the approved 7 fields +
/// consent (Owner Decision 2): fullName, phone, email, companyName,
/// companySizeRange, budgetRange, needs (chip selection), consent.
///
/// companySizeRange/budgetRange dropdown options below are a working,
/// explicitly-illustrative set (Owner Decision 3 — no canonical enum is
/// authoritative yet); the backend stores them as free `text`, not a
/// constrained enum, so any label here round-trips safely.
///
/// The raw mockup shows no consent checkbox (only the field stack + Needs
/// chips + submit button), but CreateLeadDto requires `consent: true` —
/// added here as a documented technical necessity, not fabricated design.
class BusinessLeadScreen extends StatefulWidget {
  const BusinessLeadScreen({super.key});
  @override
  State<BusinessLeadScreen> createState() => _BusinessLeadScreenState();
}

const _companySizeOptions = ['1-5 nhân sự', '5-20 nhân sự', '20-50 nhân sự', '50-200 nhân sự', '200+ nhân sự'];
const _budgetOptions = ['<5 triệu/tháng', '5-20 triệu/tháng', '20-50 triệu/tháng', '50-100 triệu/tháng', '>100 triệu/tháng'];
const _needsOptions = [
  ('accounting', 'Kế toán'),
  ('einvoice', 'Hoá đơn điện tử'),
  ('digital_signature', 'Chữ ký số'),
  ('hr', 'Nhân sự'),
  ('other', 'Khác'),
];

class _BusinessLeadScreenState extends State<BusinessLeadScreen> {
  final _fullNameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _emailController = TextEditingController();
  final _companyNameController = TextEditingController();
  String? _companySize;
  String? _budget;
  final Set<String> _needs = {};
  bool _consent = false;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _fullNameController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    _companyNameController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_fullNameController.text.trim().isEmpty || _phoneController.text.trim().isEmpty || _emailController.text.trim().isEmpty) {
      setState(() => _error = 'Vui lòng điền họ tên, số điện thoại và email');
      return;
    }
    if (_needs.isEmpty) {
      setState(() => _error = 'Chọn ít nhất một nhu cầu');
      return;
    }
    if (!_consent) {
      setState(() => _error = 'Bạn cần đồng ý để CHỌNAI chuyển yêu cầu tư vấn');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ApiClient.post('/business/leads', {
        'fullName': _fullNameController.text.trim(),
        'phone': _phoneController.text.trim(),
        'email': _emailController.text.trim(),
        if (_companyNameController.text.trim().isNotEmpty) 'companyName': _companyNameController.text.trim(),
        if (_companySize != null) 'companySizeRange': _companySize,
        if (_budget != null) 'budgetRange': _budget,
        'needs': _needs.toList(),
        'consent': true,
      });
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Nhận tư vấn miễn phí')),
      body: ListView(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        children: [
          TextField(controller: _fullNameController, decoration: const InputDecoration(labelText: 'Họ và tên')),
          const SizedBox(height: ChonaiSpacing.s12),
          TextField(controller: _phoneController, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Số điện thoại')),
          const SizedBox(height: ChonaiSpacing.s12),
          TextField(controller: _emailController, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email')),
          const SizedBox(height: ChonaiSpacing.s12),
          TextField(controller: _companyNameController, decoration: const InputDecoration(labelText: 'Tên doanh nghiệp')),
          const SizedBox(height: ChonaiSpacing.s12),
          DropdownButtonFormField<String>(
            initialValue: _companySize,
            decoration: const InputDecoration(labelText: 'Số lượng nhân sự'),
            items: [for (final o in _companySizeOptions) DropdownMenuItem(value: o, child: Text(o))],
            onChanged: (v) => setState(() => _companySize = v),
          ),
          const SizedBox(height: ChonaiSpacing.s12),
          DropdownButtonFormField<String>(
            initialValue: _budget,
            decoration: const InputDecoration(labelText: 'Ngân sách dự kiến'),
            items: [for (final o in _budgetOptions) DropdownMenuItem(value: o, child: Text(o))],
            onChanged: (v) => setState(() => _budget = v),
          ),
          const SizedBox(height: ChonaiSpacing.s16),
          const Text('Nhu cầu', style: TextStyle(color: ChonaiColors.textTertiary, fontSize: 12, fontWeight: FontWeight.w600)),
          const SizedBox(height: ChonaiSpacing.s8),
          Wrap(
            spacing: ChonaiSpacing.s8,
            runSpacing: ChonaiSpacing.s8,
            children: [
              for (final (value, label) in _needsOptions)
                FilterChip(
                  label: Text(label),
                  selected: _needs.contains(value),
                  onSelected: (sel) => setState(() => sel ? _needs.add(value) : _needs.remove(value)),
                ),
            ],
          ),
          const SizedBox(height: ChonaiSpacing.s16),
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: _consent,
            onChanged: (v) => setState(() => _consent = v ?? false),
            title: const Text('Tôi đồng ý để CHỌNAI chuyển thông tin này tới đơn vị tư vấn phù hợp', style: TextStyle(fontSize: 13)),
          ),
          const SizedBox(height: ChonaiSpacing.s16),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: ChonaiSpacing.s12), child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError))),
          ElevatedButton(onPressed: _saving ? null : _submit, child: Text(_saving ? 'Đang gửi…' : 'Gửi yêu cầu')),
        ],
      ),
    );
  }
}
