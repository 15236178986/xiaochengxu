Component({
  properties: {
    teacher: {
      type: Object,
      value: {}
    }
  },
  methods: {
    onTapCard() {
      this.triggerEvent('select', { teacherId: this.data.teacher._id });
    }
  }
});
